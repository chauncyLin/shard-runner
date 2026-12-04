import type { AssessmentOutcome, CompetencyAssessment, LearnerProfile, RecordedEvaluationSummary } from "./learner.js";
import type { ContentVersionId, IdempotencyKey, LearnerId, LearningUnitId, ReviewActivityId } from "./identifiers.js";
import type { EvaluationEvent } from "./audit.js";
import type { DomainError, Result, Clock, IdGenerator } from "./contracts.js";
import type { ReviewActivity } from "./review.js";
import type {
  CompetencyAssessmentRepository,
  KnowledgeBaseRepository,
  LearnerProfileRepository,
  ReviewActivityRepository,
} from "./repositories.js";

export type EvaluationAppendOutcome = Readonly<{
  value: Readonly<{ event: EvaluationEvent; profile: LearnerProfile }>;
  replayed: boolean;
}>;

export interface EvaluationRecorder {
  append(
    event: EvaluationEvent,
    profile: LearnerProfile,
    idempotencyKey: IdempotencyKey,
  ): Promise<Result<EvaluationAppendOutcome, DomainError>>;
}

export interface EvaluationRecordingDependencies {
  readonly store: EvaluationRecorder;
}

export interface ProgressDependencies {
  readonly knowledgeBases: KnowledgeBaseRepository;
  readonly learnerProfiles: LearnerProfileRepository;
  readonly competencies: CompetencyAssessmentRepository;
  readonly reviewActivities: ReviewActivityRepository;
}

export interface ProgressView {
  readonly learnerId: LearnerId;
  readonly contentVersion: ContentVersionId;
  readonly completedUnitIds: readonly LearningUnitId[];
  readonly uncompletedPrerequisiteUnitIds: readonly LearningUnitId[];
  readonly competencyAssessments: readonly CompetencyAssessment[];
  readonly scheduledReviewActivities: readonly ReviewActivity[];
}

const invalidEvaluation = (): Result<never, DomainError> => ({
  ok: false,
  error: {
    kind: "validation",
    field: "evaluation.validity",
    message: "only valid evaluations can be recorded",
  },
});

/** Records only valid evaluations through the store's atomic, idempotent ledger/projection boundary. */
export class EvaluationRecordingService {
  public constructor(private readonly dependencies: EvaluationRecordingDependencies) {}

  public async record(
    event: EvaluationEvent,
    profile: LearnerProfile,
    idempotencyKey: IdempotencyKey,
  ): Promise<Result<Readonly<{ event: EvaluationEvent; profile: LearnerProfile; replayed: boolean }>, DomainError>> {
    if (event.validity !== "valid") return invalidEvaluation();
    const recorded = await this.dependencies.store.append(event, profile, idempotencyKey);
    if (!recorded.ok) return recorded;
    return {
      ok: true,
      value: {
        event: recorded.value.value.event,
        profile: recorded.value.value.profile,
        replayed: recorded.value.replayed,
      },
    };
  }
}

/** Produces a version-pinned, learner-isolated view of the learner's current progress. */
export class LearnerProgressService {
  public constructor(private readonly dependencies: ProgressDependencies) {}

  public async getProgress(learnerId: LearnerId, contentVersion: ContentVersionId): Promise<Result<ProgressView, DomainError>> {
    const [snapshotResult, profileResult] = await Promise.all([
      this.dependencies.knowledgeBases.getPublished(contentVersion),
      this.dependencies.learnerProfiles.get(learnerId, contentVersion),
    ]);
    if (!snapshotResult.ok) return snapshotResult;
    if (!profileResult.ok) return profileResult;

    const profile = profileResult.value;
    const completedUnitIds = [...new Set(profile.completedUnitIds)];
    const completed = new Set(completedUnitIds);
    const uncompletedPrerequisiteUnitIds = [...new Set(
      snapshotResult.value.units.flatMap((unit) => unit.prerequisiteUnitIds),
    )].filter((unitId) => !completed.has(unitId));
    const [competencyAssessments, scheduledReviewActivities] = await Promise.all([
      this.dependencies.competencies.listForLearner(learnerId, contentVersion),
      this.dependencies.reviewActivities.listScheduled(learnerId, contentVersion),
    ]);

    return {
      ok: true,
      value: {
        learnerId,
        contentVersion,
        completedUnitIds,
        uncompletedPrerequisiteUnitIds,
        competencyAssessments,
        scheduledReviewActivities,
      },
    };
  }
}
/** Input evaluations used to calculate a learning-unit competency assessment. */
export interface CompetencyAssessmentRequest {
  readonly learnerId: LearnerId;
  readonly unitId: LearningUnitId;
  readonly contentVersion: ContentVersionId;
  readonly evaluations: readonly RecordedEvaluationSummary[];
}

export type CompetencyAssessmentCompletion =
  | Readonly<{ kind: "scored"; assessment: CompetencyAssessment; reviewActivity?: ReviewActivity; profile: LearnerProfile }>
  | Readonly<{ kind: "unscorable"; outcome: Extract<AssessmentOutcome, { kind: "unscorable" }>; profile: LearnerProfile }>;

export interface CompetencyAndReviewDependencies {
  readonly learnerProfiles: LearnerProfileRepository;
  readonly competencies: CompetencyAssessmentRepository;
  readonly reviewActivities: ReviewActivityRepository;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

const assessmentProfileMismatch = (): Result<never, DomainError> => ({
  ok: false,
  error: { kind: "validation", field: "assessment", message: "learner and content version must match the learner profile" },
});

/** Calculates competency from evaluated questions and manages the resulting scheduled review lifecycle. */
export class CompetencyAndReviewService {
  public constructor(private readonly dependencies: CompetencyAndReviewDependencies) {}

  public async completeUnitAssessment(
    request: CompetencyAssessmentRequest,
  ): Promise<Result<CompetencyAssessmentCompletion, DomainError>> {
    const profileResult = await this.dependencies.learnerProfiles.get(request.learnerId, request.contentVersion);
    if (!profileResult.ok) return profileResult;
    const profile = profileResult.value;
    if (profile.learnerId !== request.learnerId || profile.activeContentVersion !== request.contentVersion) return assessmentProfileMismatch();

    if (request.evaluations.length === 0) {
      return {
        ok: true,
        value: {
          kind: "unscorable",
          outcome: { kind: "unscorable", unitId: request.unitId, reason: "No evaluated questions are available for this assessment." },
          profile,
        },
      };
    }

    const correctQuestionCount = request.evaluations.filter((evaluation) => evaluation.result === "correct").length;
    const evaluatedQuestionIds = request.evaluations.map((evaluation) => evaluation.questionId) as [RecordedEvaluationSummary["questionId"], ...RecordedEvaluationSummary["questionId"][]];
    const assessment: CompetencyAssessment = {
      id: this.dependencies.ids.next("competency-assessment") as CompetencyAssessment["id"],
      learnerId: request.learnerId,
      unitId: request.unitId,
      evaluatedQuestionIds,
      correctQuestionCount,
      evaluatedQuestionCount: request.evaluations.length,
      score: Math.round((100 * correctQuestionCount) / request.evaluations.length),
      assessedAt: this.dependencies.clock.now(),
      contentVersion: request.contentVersion,
    };
    const assessmentSaved = await this.dependencies.competencies.save(assessment);
    if (!assessmentSaved.ok) return assessmentSaved;

    const reviewActivity = assessment.score < 80
      ? {
          id: this.dependencies.ids.next("review-activity") as ReviewActivity["id"],
          learnerId: request.learnerId,
          unitId: request.unitId,
          sourceCompetencyId: assessment.id,
          status: "scheduled" as const,
          scheduledAt: this.dependencies.clock.now(),
          contentVersion: request.contentVersion,
        }
      : undefined;
    if (reviewActivity) {
      const reviewSaved = await this.dependencies.reviewActivities.save(reviewActivity);
      if (!reviewSaved.ok) return reviewSaved;
    }

    const updatedProfile: LearnerProfile = {
      ...profile,
      completedUnitIds: profile.completedUnitIds.includes(request.unitId) ? profile.completedUnitIds : [...profile.completedUnitIds, request.unitId],
      competencyIds: [...profile.competencyIds, assessment.id],
      reviewIds: reviewActivity ? [...profile.reviewIds, reviewActivity.id] : profile.reviewIds,
    };
    const profileSaved = await this.dependencies.learnerProfiles.save(updatedProfile);
    if (!profileSaved.ok) return profileSaved;
    if (reviewActivity) {
      return { ok: true, value: { kind: "scored", assessment, reviewActivity, profile: profileSaved.value } };
    }
    return { ok: true, value: { kind: "scored", assessment, profile: profileSaved.value } };
  }

  public async completeReview(
    learnerId: LearnerId,
    contentVersion: ContentVersionId,
    reviewId: ReviewActivityId,
    outcome: NonNullable<ReviewActivity["outcome"]>,
  ): Promise<Result<ReviewActivity, DomainError>> {
    const activityResult = await this.dependencies.reviewActivities.get(reviewId);
    if (!activityResult.ok) return activityResult;
    const activity = activityResult.value;
    if (activity.learnerId !== learnerId || activity.contentVersion !== contentVersion) {
      return { ok: false, error: { kind: "not-found", resource: "review-activity", id: reviewId } };
    }
    if (activity.status === "completed") {
      return { ok: false, error: { kind: "conflict", resource: "review-activity", message: "review activity is already completed" } };
    }
    return this.dependencies.reviewActivities.save({
      ...activity,
      status: "completed",
      outcome,
      completedAt: this.dependencies.clock.now(),
    });
  }
}
