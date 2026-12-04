import type { ContentVersionId, LearnerId, LearningUnitId } from "./identifiers.js";
import type { KnowledgeBaseSnapshot, LearningUnit } from "./content.js";
import type { DomainError, Result } from "./contracts.js";
import type { LearnerProfile } from "./learner.js";
import type { Question } from "./question.js";
import type { KnowledgeBaseRepository, LearnerProfileRepository, ReviewActivityRepository } from "./repositories.js";

export type SessionSelectionSource = "selected-unit" | "scheduled-review" | "profile-unit";

export interface PresentedActivity {
  readonly kind: "question";
  readonly source: SessionSelectionSource;
  readonly learningUnit: LearningUnit;
  readonly question: Question;
  readonly contentVersion: ContentVersionId;
}

export interface NoActivity {
  readonly kind: "no-activity";
  readonly reason: "selected-unit-has-no-question" | "no-assessable-unit-available";
  readonly contentVersion: ContentVersionId;
}

export type SessionStartResult = PresentedActivity | NoActivity;

export interface SessionDependencies {
  readonly knowledgeBases: KnowledgeBaseRepository;
  readonly learnerProfiles: LearnerProfileRepository;
  readonly reviewActivities: ReviewActivityRepository;
}

const unavailable = (message: string): Result<never, DomainError> => ({
  ok: false,
  error: { kind: "unavailable", message },
});

const presentQuestion = (
  snapshot: KnowledgeBaseSnapshot,
  unit: LearningUnit | undefined,
  source: SessionSelectionSource,
): PresentedActivity | undefined => {
  if (unit === undefined) return undefined;
  const question = snapshot.questions.find((candidate) =>
    candidate.unitId === unit.id
    && candidate.contentVersion === snapshot.contentVersion
    && unit.questionIds.includes(candidate.id),
  );
  return question === undefined
    ? undefined
    : { kind: "question", source, learningUnit: unit, question, contentVersion: snapshot.contentVersion };
};

const unitById = (snapshot: KnowledgeBaseSnapshot, unitId: LearningUnitId): LearningUnit | undefined =>
  snapshot.units.find((unit) => unit.id === unitId && unit.contentVersion === snapshot.contentVersion);

/** Starts a version-pinned session without creating an evaluation or other learner event. */
export class SessionOrchestrator {
  public constructor(private readonly dependencies: SessionDependencies) {}

  public async startSession(
    learnerId: LearnerId,
    contentVersion: ContentVersionId,
    selectedUnitId?: LearningUnitId,
  ): Promise<Result<SessionStartResult, DomainError>> {
    const snapshotResult = await this.dependencies.knowledgeBases.getPublished(contentVersion);
    if (!snapshotResult.ok) return snapshotResult;
    const snapshot = snapshotResult.value;

    if (selectedUnitId !== undefined) {
      const selectedUnit = unitById(snapshot, selectedUnitId);
      if (selectedUnit === undefined) {
        return unavailable("the selected learning unit is not available in the published content version");
      }
      return {
        ok: true,
        value: presentQuestion(snapshot, selectedUnit, "selected-unit")
          ?? { kind: "no-activity", reason: "selected-unit-has-no-question", contentVersion },
      };
    }

    const profileResult = await this.dependencies.learnerProfiles.get(learnerId, contentVersion);
    if (!profileResult.ok && profileResult.error.kind !== "not-found") return profileResult;
    const profile = profileResult.ok ? profileResult.value : undefined;

    const scheduledReviews = await this.dependencies.reviewActivities.listScheduled(learnerId, contentVersion);
    for (const review of scheduledReviews) {
      const activity = presentQuestion(snapshot, unitById(snapshot, review.unitId), "scheduled-review");
      if (activity !== undefined) return { ok: true, value: activity };
    }

    if (profile !== undefined) {
      const profileActivity = this.findProfileActivity(snapshot, profile);
      if (profileActivity !== undefined) return { ok: true, value: profileActivity };
    }

    return { ok: true, value: { kind: "no-activity", reason: "no-assessable-unit-available", contentVersion } };
  }

  private findProfileActivity(snapshot: KnowledgeBaseSnapshot, profile: LearnerProfile): PresentedActivity | undefined {
    for (const unitId of profile.completedUnitIds) {
      const unit = unitById(snapshot, unitId);
      if (unit === undefined) continue;
      const activity = presentQuestion(snapshot, unit, "profile-unit");
      if (activity !== undefined) return activity;
    }
    return undefined;
  }
}
