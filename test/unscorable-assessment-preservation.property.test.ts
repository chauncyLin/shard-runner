import * as fc from "fast-check";
import {
  CompetencyAndReviewService,
  ids,
  type Clock,
  type CompetencyAssessment,
  type IdGenerator,
  type LearnerProfile,
  type ReviewActivity,
} from "../src/domain/index.js";
import {
  InMemoryCompetencyAssessmentRepository,
  InMemoryLearnerProfileRepository,
  InMemoryReviewActivityRepository,
} from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const identifier = fc.stringMatching(/^[a-z][a-z0-9]{0,16}$/);

interface ExistingLearnerState {
  readonly suffix: string;
  readonly completedUnitCount: number;
  readonly evaluationCount: number;
  readonly competencyCount: number;
  readonly reviewCount: number;
  readonly projectCount: number;
}

const existingLearnerState: fc.Arbitrary<ExistingLearnerState> = fc.record({
  suffix: identifier,
  completedUnitCount: fc.integer({ min: 0, max: 3 }),
  evaluationCount: fc.integer({ min: 0, max: 3 }),
  competencyCount: fc.integer({ min: 1, max: 3 }),
  reviewCount: fc.integer({ min: 1, max: 3 }),
  projectCount: fc.integer({ min: 0, max: 3 }),
});

const values = <T>(count: number, create: (index: number) => T): readonly T[] =>
  Array.from({ length: count }, (_, index) => create(index + 1));

/**
 * Property 14: Unscorable assessments preserve learner state.
 * **Validates: Requirements 7.3**
 */
export const unscorableAssessmentPreservationProperty = async (): Promise<void> => {
  await fc.assert(
    fc.asyncProperty(existingLearnerState, async (state) => {
      const learnerId = ids.learner(`learner-${state.suffix}`);
      const version = ids.contentVersion(`version-${state.suffix}`);
      const unitId = ids.learningUnit(`unscorable-unit-${state.suffix}`);
      const competencyIds = values(state.competencyCount, (index) => ids.competencyAssessment(`competency-${state.suffix}-${index}`));
      const reviewIds = values(state.reviewCount, (index) => ids.reviewActivity(`review-${state.suffix}-${index}`));
      const learnerProfile: LearnerProfile = {
        learnerId,
        activeContentVersion: version,
        completedUnitIds: values(state.completedUnitCount, (index) => ids.learningUnit(`completed-unit-${state.suffix}-${index}`)),
        evaluationIds: values(state.evaluationCount, (index) => ids.evaluationEvent(`evaluation-${state.suffix}-${index}`)),
        competencyIds,
        reviewIds,
        completedProjectRunIds: values(state.projectCount, (index) => ids.projectRun(`project-run-${state.suffix}-${index}`)),
      };
      const competencies: readonly CompetencyAssessment[] = competencyIds.map((id, index) => ({
        id,
        learnerId,
        unitId: ids.learningUnit(`historical-unit-${state.suffix}-${index}`),
        evaluatedQuestionIds: [ids.question(`historical-question-${state.suffix}-${index}`)],
        correctQuestionCount: 1,
        evaluatedQuestionCount: 1,
        score: 100,
        assessedAt: "2025-01-01T00:00:00.000Z",
        contentVersion: version,
      }));
      const reviews: readonly ReviewActivity[] = reviewIds.map((id, index) => ({
        id,
        learnerId,
        unitId: ids.learningUnit(`review-unit-${state.suffix}-${index}`),
        sourceCompetencyId: competencyIds[index % competencyIds.length]!,
        status: "scheduled",
        scheduledAt: "2025-01-01T00:00:00.000Z",
        contentVersion: version,
      }));
      const profiles = new InMemoryLearnerProfileRepository();
      const competencyRepository = new InMemoryCompetencyAssessmentRepository(competencies);
      const reviewRepository = new InMemoryReviewActivityRepository(reviews);
      await profiles.save(learnerProfile);
      const clock: Clock = { now: () => ids.timestamp("2025-01-02T00:00:00.000Z") };
      const idGenerator: IdGenerator = { next: () => { throw new Error("an unscorable assessment must not create records"); } };
      const service = new CompetencyAndReviewService({
        learnerProfiles: profiles,
        competencies: competencyRepository,
        reviewActivities: reviewRepository,
        clock,
        ids: idGenerator,
      });

      const beforeProfile = await profiles.get(learnerId, version);
      const beforeCompetencies = await competencyRepository.listForLearner(learnerId, version);
      const beforeReviews = await reviewRepository.listScheduled(learnerId, version);
      assert(beforeProfile.ok, "the generated learner profile is available before assessment completion");
      if (!beforeProfile.ok) return;

      const completion = await service.completeUnitAssessment({
        learnerId,
        unitId,
        contentVersion: version,
        evaluations: [],
      });

      assert(completion.ok && completion.value.kind === "unscorable", "zero evaluated questions return an unscorable outcome");
      if (!completion.ok || completion.value.kind !== "unscorable") return;
      assert(completion.value.outcome.unitId === unitId, "the unscorable outcome identifies the requested learning unit");
      assert(completion.value.outcome.reason.length > 0, "the unscorable outcome explains why scoring is unavailable");
      assert(JSON.stringify(completion.value.profile) === JSON.stringify(beforeProfile.value), "the returned unscorable profile is unchanged");

      const afterProfile = await profiles.get(learnerId, version);
      const afterCompetencies = await competencyRepository.listForLearner(learnerId, version);
      const afterReviews = await reviewRepository.listScheduled(learnerId, version);
      assert(afterProfile.ok && JSON.stringify(afterProfile.value) === JSON.stringify(beforeProfile.value), "unscorable completion does not modify the stored learner profile");
      assert(JSON.stringify(afterCompetencies) === JSON.stringify(beforeCompetencies), "unscorable completion does not add or modify competency assessments");
      assert(JSON.stringify(afterReviews) === JSON.stringify(beforeReviews), "unscorable completion does not add or modify scheduled review activities");
    }),
    { numRuns: 100 },
  );
};

void unscorableAssessmentPreservationProperty();
