import { EvaluationRecordingService, LearnerProgressService, ids, type CompetencyAssessment, type EvaluationEvent, type KnowledgeBaseSnapshot, type LearnerProfile, type ReviewActivity } from "../src/domain/index.js";
import {
  InMemoryCompetencyAssessmentRepository,
  InMemoryEvaluationLedger,
  InMemoryKnowledgeBaseRepository,
  InMemoryLearnerEvaluationStore,
  InMemoryLearnerProfileRepository,
  InMemoryReviewActivityRepository,
} from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const version = ids.contentVersion("progress-v1");
const learner = ids.learner("learner-a");
const otherLearner = ids.learner("learner-b");
const prerequisiteUnit = ids.learningUnit("prerequisite-unit");
const completedUnit = ids.learningUnit("completed-unit");
const profile: LearnerProfile = {
  learnerId: learner,
  activeContentVersion: version,
  completedUnitIds: [completedUnit],
  evaluationIds: [],
  competencyIds: [ids.competencyAssessment("assessment-a")],
  reviewIds: [ids.reviewActivity("review-a")],
  completedProjectRunIds: [],
};
const event: EvaluationEvent = {
  id: ids.evaluationEvent("evaluation-a"),
  learnerId: learner,
  response: "A",
  responseRedacted: false,
  questionId: ids.question("question-a"),
  unitId: completedUnit,
  validity: "valid",
  result: "correct",
  evaluator: { type: "rule", version: "1" },
  feedback: "Correct",
  completedAt: "2025-01-01T00:00:00.000Z",
  contentVersion: version,
};

const snapshot: KnowledgeBaseSnapshot = {
  id: ids.knowledgeBase("progress-catalog"),
  contentVersion: version,
  status: "published",
  publishedAt: "2025-01-01T00:00:00.000Z",
  domains: [],
  units: [
    {
      id: prerequisiteUnit, topic: "Foundations", objective: "Learn foundations", learningContent: "Content",
      sourceIds: [], contentVersion: version, prerequisiteUnitIds: [], questionIds: [], scenarioIds: [], capabilityTags: [], safetyNotes: [],
      specialization: "general", domainIds: [ids.knowledgeDomain("linux-operations")],
    },
    {
      id: completedUnit, topic: "Advanced", objective: "Apply foundations", learningContent: "Content",
      sourceIds: [], contentVersion: version, prerequisiteUnitIds: [prerequisiteUnit], questionIds: [], scenarioIds: [], capabilityTags: [], safetyNotes: [],
      specialization: "general", domainIds: [ids.knowledgeDomain("linux-operations")],
    },
  ],
  prerequisiteEdges: [{ fromUnitId: prerequisiteUnit, toUnitId: completedUnit }],
  sources: [], questions: [], sourceIds: [], questionIds: [], scenarioIds: [], projectIds: [],
};
const competency: CompetencyAssessment = {
  id: ids.competencyAssessment("assessment-a"), learnerId: learner, unitId: completedUnit,
  evaluatedQuestionIds: [event.questionId], correctQuestionCount: 1, evaluatedQuestionCount: 1, score: 100,
  assessedAt: "2025-01-01T00:00:00.000Z", contentVersion: version,
};
const review: ReviewActivity = {
  id: ids.reviewActivity("review-a"), learnerId: learner, unitId: prerequisiteUnit,
  sourceCompetencyId: competency.id, status: "scheduled", scheduledAt: "2025-01-01T00:00:00.000Z", contentVersion: version,
};

export const learnerProgressExamples = async (): Promise<void> => {
  const store = new InMemoryLearnerEvaluationStore();
  const recorder = new EvaluationRecordingService({ store });
  const invalid = await recorder.record({ ...event, id: ids.evaluationEvent("invalid"), validity: "invalid" }, profile, ids.idempotencyKey("invalid"));
  assert(!invalid.ok && store.eventCount() === 0, "invalid evaluations roll back without ledger or profile side effects");

  const recorded = await recorder.record(event, profile, ids.idempotencyKey("record"));
  assert(recorded.ok && !recorded.value.replayed && recorded.value.profile.evaluationIds[0] === event.id, "valid evaluations append immutable events and project their identifiers");
  const retried = await recorder.record({ ...event, response: "changed" }, profile, ids.idempotencyKey("record"));
  assert(retried.ok && retried.value.replayed && retried.value.event.response === "A" && store.eventCount() === 1, "duplicate retries return the original immutable event without a duplicate");

  const catalog = new InMemoryKnowledgeBaseRepository();
  const profiles = new InMemoryLearnerProfileRepository();
  await catalog.savePublished(snapshot);
  await profiles.save(profile);
  await profiles.save({ ...profile, learnerId: otherLearner, completedUnitIds: [prerequisiteUnit], competencyIds: [], reviewIds: [] });
  const progress = new LearnerProgressService({
    knowledgeBases: catalog,
    learnerProfiles: profiles,
    competencies: new InMemoryCompetencyAssessmentRepository([competency]),
    reviewActivities: new InMemoryReviewActivityRepository([review]),
  });
  const view = await progress.getProgress(learner, version);
  assert(view.ok && view.value.completedUnitIds.includes(completedUnit), "progress returns completed units for the requested learner");
  assert(view.ok && view.value.uncompletedPrerequisiteUnitIds.includes(prerequisiteUnit), "progress identifies prerequisite units not yet completed");
  assert(view.ok && view.value.competencyAssessments[0]?.unitId === completedUnit, "progress returns competency records with their units");
  assert(view.ok && view.value.scheduledReviewActivities[0]?.unitId === prerequisiteUnit, "progress returns scheduled reviews with their units");
  const otherView = await progress.getProgress(otherLearner, version);
  assert(otherView.ok && otherView.value.competencyAssessments.length === 0 && otherView.value.scheduledReviewActivities.length === 0, "progress data is isolated between learners");
};

void learnerProgressExamples();
