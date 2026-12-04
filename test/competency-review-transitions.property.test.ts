import * as fc from "fast-check";
import {
  CompetencyAndReviewService,
  ids,
  type Clock,
  type IdGenerator,
  type LearnerProfile,
  type RecordedEvaluationSummary,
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
const evaluatedResults = fc.array(fc.constantFrom<RecordedEvaluationSummary["result"]>("correct", "incorrect", "incomplete"), {
  minLength: 1,
  maxLength: 100,
});
const reviewOutcome = fc.constantFrom<NonNullable<ReviewActivity["outcome"]>>("passed", "needs-more-practice");

const profile = (
  learnerId: LearnerProfile["learnerId"],
  contentVersion: LearnerProfile["activeContentVersion"],
): LearnerProfile => ({
  learnerId,
  activeContentVersion: contentVersion,
  completedUnitIds: [],
  evaluationIds: [],
  competencyIds: [],
  reviewIds: [],
  completedProjectRunIds: [],
});

const createService = async (initialProfile: LearnerProfile): Promise<{
  readonly service: CompetencyAndReviewService;
  readonly reviews: InMemoryReviewActivityRepository;
}> => {
  const profiles = new InMemoryLearnerProfileRepository();
  await profiles.save(initialProfile);
  const reviews = new InMemoryReviewActivityRepository();
  let nextId = 0;
  const clock: Clock = { now: () => ids.timestamp("2025-02-03T04:05:06.000Z") };
  const idGenerator: IdGenerator = { next: (namespace) => `${namespace}-${++nextId}` };

  return {
    service: new CompetencyAndReviewService({
      learnerProfiles: profiles,
      competencies: new InMemoryCompetencyAssessmentRepository(),
      reviewActivities: reviews,
      clock,
      ids: idGenerator,
    }),
    reviews,
  };
};

/**
 * Property 13: Scored learning transitions calculate competency and schedule review.
 * **Validates: Requirements 7.2, 7.4, 7.6**
 */
export const competencyAndReviewTransitionsProperty = async (): Promise<void> => {
  await fc.assert(
    fc.asyncProperty(identifier, evaluatedResults, reviewOutcome, async (suffix, results, outcome) => {
      const learnerId = ids.learner(`learner-${suffix}`);
      const contentVersion = ids.contentVersion(`version-${suffix}`);
      const unitId = ids.learningUnit(`unit-${suffix}`);
      const evaluations: readonly RecordedEvaluationSummary[] = results.map((result, index) => ({
        questionId: ids.question(`question-${suffix}-${index}`),
        result,
      }));
      const { service, reviews } = await createService(profile(learnerId, contentVersion));

      const completed = await service.completeUnitAssessment({ learnerId, unitId, contentVersion, evaluations });
      assert(completed.ok, "every non-empty evaluated assessment is scored");
      if (!completed.ok || completed.value.kind !== "scored") return;

      const expectedCorrectCount = evaluations.filter((evaluation) => evaluation.result === "correct").length;
      const expectedScore = Math.round((100 * expectedCorrectCount) / evaluations.length);
      const { assessment, reviewActivity, profile: updatedProfile } = completed.value;
      assert(assessment.correctQuestionCount === expectedCorrectCount, "the assessment retains the correct evaluation count");
      assert(assessment.evaluatedQuestionCount === evaluations.length, "the assessment retains the evaluated question count");
      assert(assessment.score === expectedScore && assessment.score >= 0 && assessment.score <= 100, "the assessment score is the bounded nearest whole-number correct percentage");
      assert(assessment.unitId === unitId && assessment.evaluatedQuestionIds.length === evaluations.length, "the assessment is associated with every evaluated question in the requested unit");
      assert(updatedProfile.completedUnitIds.includes(unitId) && updatedProfile.competencyIds.includes(assessment.id), "a scored assessment updates the learner competency profile");

      if (expectedScore < 80) {
        assert(reviewActivity !== undefined, "a score below 80 schedules a review");
        if (!reviewActivity) return;
        assert(reviewActivity.status === "scheduled" && reviewActivity.unitId === unitId && reviewActivity.sourceCompetencyId === assessment.id, "the scheduled review belongs to the assessed unit and competency");
        assert(updatedProfile.reviewIds.includes(reviewActivity.id), "the learner profile includes the scheduled review");

        const completedReview = await service.completeReview(learnerId, contentVersion, reviewActivity.id, outcome);
        assert(completedReview.ok, "a scheduled review can be completed");
        if (!completedReview.ok) return;
        assert(completedReview.value.status === "completed" && completedReview.value.outcome === outcome, "review completion records its outcome");
        assert(completedReview.value.completedAt === "2025-02-03T04:05:06.000Z", "review completion records its timestamp");
        assert((await reviews.listScheduled(learnerId, contentVersion)).every((activity) => activity.id !== reviewActivity.id), "a completed review is no longer scheduled");
      } else {
        assert(reviewActivity === undefined, "a score of 80 or above does not schedule a review");
        assert((await reviews.listScheduled(learnerId, contentVersion)).length === 0, "no review is stored at or above the 80 threshold");
      }
    }),
    { numRuns: 100 },
  );
};

void competencyAndReviewTransitionsProperty();
