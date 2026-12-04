import {
  CompetencyAndReviewService,
  ids,
  type Clock,
  type IdGenerator,
  type LearnerProfile,
  type RecordedEvaluationSummary,
} from "../src/domain/index.js";
import {
  InMemoryCompetencyAssessmentRepository,
  InMemoryLearnerProfileRepository,
  InMemoryReviewActivityRepository,
} from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const learnerId = ids.learner("learner-1");
const version = ids.contentVersion("content-v1");
const unitId = ids.learningUnit("unit-1");
const profile = (): LearnerProfile => ({
  learnerId,
  activeContentVersion: version,
  completedUnitIds: [],
  evaluationIds: [],
  competencyIds: [],
  reviewIds: [],
  completedProjectRunIds: [],
});

const evaluations = (correctCount: number, total: number): readonly RecordedEvaluationSummary[] =>
  Array.from({ length: total }, (_, index) => ({
    questionId: ids.question(`question-${index + 1}`),
    result: index < correctCount ? "correct" : "incorrect",
  }));

const createService = async (): Promise<{
  service: CompetencyAndReviewService;
  competencies: InMemoryCompetencyAssessmentRepository;
  reviews: InMemoryReviewActivityRepository;
  profiles: InMemoryLearnerProfileRepository;
}> => {
  const profiles = new InMemoryLearnerProfileRepository();
  await profiles.save(profile());
  const competencies = new InMemoryCompetencyAssessmentRepository();
  const reviews = new InMemoryReviewActivityRepository();
  let nextId = 0;
  const clock: Clock = { now: () => ids.timestamp("2025-02-03T04:05:06.000Z") };
  const idGenerator: IdGenerator = { next: (namespace) => `${namespace}-${++nextId}` };
  return {
    service: new CompetencyAndReviewService({ learnerProfiles: profiles, competencies, reviewActivities: reviews, clock, ids: idGenerator }),
    competencies,
    reviews,
    profiles,
  };
};

const completesScoredAssessmentsAndSchedulesLowScores = async (): Promise<void> => {
  const lowScore = await createService();
  const scored79 = await lowScore.service.completeUnitAssessment({ learnerId, unitId, contentVersion: version, evaluations: evaluations(79, 100) });
  assert(scored79.ok && scored79.value.kind === "scored", "a non-empty assessment is scored");
  if (!scored79.ok || scored79.value.kind !== "scored") return;
  assert(scored79.value.assessment.score === 79, "79% is recorded as 79");
  assert(scored79.value.reviewActivity?.status === "scheduled" && scored79.value.reviewActivity.unitId === unitId, "a 79 score schedules a review for the same unit");
  assert(scored79.value.profile.completedUnitIds.includes(unitId) && scored79.value.profile.competencyIds.includes(scored79.value.assessment.id), "a scored assessment updates the learner profile");

  const threshold = await createService();
  const scored80 = await threshold.service.completeUnitAssessment({ learnerId, unitId, contentVersion: version, evaluations: evaluations(4, 5) });
  assert(scored80.ok && scored80.value.kind === "scored" && scored80.value.assessment.score === 80, "80% is recorded as 80");
  assert(scored80.ok && scored80.value.kind === "scored" && scored80.value.reviewActivity === undefined, "an 80 score does not schedule a review");

  const perfect = await createService();
  const scored100 = await perfect.service.completeUnitAssessment({ learnerId, unitId, contentVersion: version, evaluations: evaluations(1, 1) });
  assert(scored100.ok && scored100.value.kind === "scored" && scored100.value.assessment.score === 100, "a perfect assessment is recorded as 100");

  const halfRounded = await createService();
  const scoredHalf = await halfRounded.service.completeUnitAssessment({ learnerId, unitId, contentVersion: version, evaluations: evaluations(1, 8) });
  assert(scoredHalf.ok && scoredHalf.value.kind === "scored" && scoredHalf.value.assessment.score === 13, "12.5% rounds to the nearest whole score of 13");

  const reviewId = scored79.value.reviewActivity?.id;
  assert(reviewId !== undefined, "the low-score assessment creates a review to complete");
  if (!reviewId) return;
  const completed = await lowScore.service.completeReview(learnerId, version, reviewId, "passed");
  assert(completed.ok && completed.value.status === "completed" && completed.value.outcome === "passed", "review completion records its outcome");
  assert(completed.ok && completed.value.completedAt === "2025-02-03T04:05:06.000Z", "review completion records a timestamp");
  assert((await lowScore.reviews.listScheduled(learnerId, version)).length === 0, "completed reviews are no longer scheduled");
};

const preservesProfileForUnscorableAssessments = async (): Promise<void> => {
  const context = await createService();
  const before = await context.profiles.get(learnerId, version);
  assert(before.ok, "the learner profile exists before the unscorable assessment");
  const result = await context.service.completeUnitAssessment({ learnerId, unitId, contentVersion: version, evaluations: [] });
  assert(result.ok && result.value.kind === "unscorable", "zero evaluated questions returns an unscorable result");
  assert(result.ok && result.value.kind === "unscorable" && result.value.outcome.reason.length > 0, "the unscorable result explains why it cannot be scored");
  const after = await context.profiles.get(learnerId, version);
  assert(after.ok && before.ok && JSON.stringify(after.value) === JSON.stringify(before.value), "an unscorable assessment preserves the learner profile");
  assert((await context.competencies.listForLearner(learnerId, version)).length === 0, "an unscorable assessment records no competency");
  assert((await context.reviews.listScheduled(learnerId, version)).length === 0, "an unscorable assessment creates no review");
};

void (async () => {
  await completesScoredAssessmentsAndSchedulesLowScores();
  await preservesProfileForUnscorableAssessments();
})();
