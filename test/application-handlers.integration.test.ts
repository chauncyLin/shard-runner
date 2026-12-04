import {
  HumanReviewService, KnowledgeBasePublisher, KnowledgeCatalog, LearnerProgressService,
  PracticeProjectService, ScenarioEngine, SessionOrchestrator, ids, type KnowledgeBaseSnapshot, type LearnerProfile,
  type PracticeProject, type ReviewActor,
} from "../src/domain/index.js";
import { LearningApplicationHandlers } from "../src/application/index.js";
import { InMemoryCompetencyAssessmentRepository, InMemoryKnowledgeBaseRepository, InMemoryLearnerEvaluationStore, InMemoryLearnerProfileRepository, InMemoryProjectRunRepository, InMemoryReviewActivityRepository, InMemoryReviewQueueRepository, InMemoryScenarioStateRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };
const version = ids.contentVersion("application-v1");
const learnerId = ids.learner("application-learner");
const unitId = ids.learningUnit("application-unit");
const questionId = ids.question("application-question");
const projectId = ids.practiceProject("application-project");
const sourceId = ids.sourceRecord("application-source");
const clock = { now: () => ids.timestamp("2025-03-01T00:00:00.000Z") };
let sequence = 0;
const idGenerator = { next: (namespace: string) => `${namespace}-${++sequence}` };

const snapshot: KnowledgeBaseSnapshot = {
  id: ids.knowledgeBase("application-catalog"), contentVersion: version, status: "published", publishedAt: clock.now(),
  domains: ["linux-operations", "storage-layer", "compute-layer", "component-layer", "stability-assurance", "ai-capability"].map((name) => ({ id: ids.knowledgeDomain(name), name: name as KnowledgeBaseSnapshot["domains"][number]["name"], description: name, unitIds: name === "linux-operations" ? [unitId] : [] })),
  units: [{ id: unitId, topic: "Handler flow", objective: "Use typed handlers", learningContent: "Practice safely.", sourceIds: [sourceId], contentVersion: version, prerequisiteUnitIds: [], questionIds: [questionId], scenarioIds: [], capabilityTags: [], safetyNotes: [], specialization: "general", domainIds: [ids.knowledgeDomain("linux-operations")] }],
  prerequisiteEdges: [],
  sources: [{ id: sourceId, title: "Synthetic source", url: ids.url("https://example.test/source"), versionOrPublicationDate: "2025-01", retrievedAt: "2025-01-01", supportedUnitIds: [unitId], supportedProjectIds: [projectId], contentVersion: version }],
  questions: [{ id: questionId, unitId, kind: "multiple-choice", prompt: "Choose the safe option.", options: [{ id: "safe", text: "Use a sandbox" }, { id: "unsafe", text: "Use production" }], answerRule: { kind: "multiple-choice", correctOptionIds: ["safe"], selectionMode: "exact-set" }, feedback: { correct: "Correct.", incorrect: "Use the sandbox.", incomplete: "Choose an option.", nextLearningAction: "Review safety." }, contentVersion: version }],
  sourceIds: [sourceId], questionIds: [questionId], scenarioIds: [], projectIds: [projectId],
};
const profile: LearnerProfile = { learnerId, activeContentVersion: version, completedUnitIds: [], evaluationIds: [], competencyIds: [], reviewIds: [], completedProjectRunIds: [] };
const project: PracticeProject = { id: projectId, title: "Application project", referencedUnitIds: [unitId], referencedQuestionIds: [questionId], referencedScenarioIds: [], referencedSourceIds: [sourceId], objective: "Demonstrate handler wiring.", inputEnvironmentOrSymptom: "Synthetic sandbox", requiredArtifactTypes: ["diagnosis-report"], verificationCriteria: ["Evidence is complete"], safetyRequirements: ["Sandbox only"], rollbackRequirements: ["Restore the test state"], contentVersion: version };

/** Validates: Requirements 1.4, 6.2, 6.6, 7.1, 7.5, 8.4, 9.15, 9.16, 9.17 */
void (async () => {
  const knowledgeBases = new InMemoryKnowledgeBaseRepository();
  await knowledgeBases.savePublished(snapshot);
  const profiles = new InMemoryLearnerProfileRepository();
  await profiles.save(profile);
  const reviews = new InMemoryReviewActivityRepository();
  const queue = new InMemoryReviewQueueRepository();
  const runs = new InMemoryProjectRunRepository();
  const catalog = new KnowledgeCatalog(knowledgeBases);
  const reviewService = new HumanReviewService({ queue, clock, ids: idGenerator, findProjectArtifacts: async (id) => { const run = await runs.get(id); return run.ok ? run.value.artifacts : []; }, findSources: async () => snapshot.sources, findEvents: async () => [] });
  const handlers = new LearningApplicationHandlers({
    publisher: new KnowledgeBasePublisher({ repository: knowledgeBases, clock, idGenerator }), catalog,
    sessions: new SessionOrchestrator({ knowledgeBases, learnerProfiles: profiles, reviewActivities: reviews }),
    progress: new LearnerProgressService({ knowledgeBases, learnerProfiles: profiles, competencies: new InMemoryCompetencyAssessmentRepository(), reviewActivities: reviews }),
    projects: new PracticeProjectService({ projectRepository: runs, learnerProfiles: profiles, reviewQueue: queue, findProject: async (id) => id === projectId ? project : undefined, clock, ids: idGenerator, minimumConfidence: 0.8 }),
    reviews: reviewService,
    learnerProfiles: profiles, evaluationRecorder: new InMemoryLearnerEvaluationStore(),
    scenarioEngine: new ScenarioEngine({ states: new InMemoryScenarioStateRepository(), facilitator: { facilitate: async () => ({}) }, now: clock.now, uncertaintyThreshold: 0.5 }),
    findQuestion: async (requestedVersion: typeof version, id: typeof questionId) => requestedVersion === version ? snapshot.questions.find((question) => question.id === id) : undefined,
    findScenario: async () => undefined, clock, ids: idGenerator,
  });

  const unit = await handlers.browseLearningUnit(version, unitId);
  assert(unit.kind === "success" && unit.value.contentVersion === version && unit.value.sources[0]?.id === sourceId, "browsing retains version and sources");
  const started = await handlers.startSession(learnerId, version, unitId);
  assert(started.kind === "success" && started.value.kind === "question", "start handler presents the selected published question");
  const invalid = await handlers.submitSession({ learnerId, contentVersion: version, sessionId: ids.session("s1"), questionId, submission: { kind: "multiple-choice", selectedOptionIds: [] }, idempotencyKey: ids.idempotencyKey("invalid") });
  assert(invalid.kind === "success" && invalid.value.kind === "invalid-submission", "invalid submission becomes field guidance without recording an event");
  const submitted = await handlers.submitSession({ learnerId, contentVersion: version, sessionId: ids.session("s1"), questionId, submission: { kind: "multiple-choice", selectedOptionIds: ["safe"] }, idempotencyKey: ids.idempotencyKey("answer-1") });
  assert(submitted.kind === "success" && submitted.value.kind === "evaluated" && submitted.value.result === "correct", "objective submission is evaluated and recorded");
  const progress = await handlers.getProgress(learnerId, version);
  assert(progress.kind === "success" && progress.value.completedUnitIds.length === 0, "progress remains version-pinned after an evaluation event");

  const startedProject = await handlers.startProject(learnerId, projectId, { environment: { kind: "sandbox", identifier: "training-lab", verified: true, approvedScopes: ["one disposable namespace"] }, targetScope: "one disposable namespace", requestedPrivileges: ["least-privilege"], commandPlan: ["inspect evidence"], dryRun: true, boundedTargets: true, verificationPlan: "inspect evidence", rollbackEvidence: "restore namespace" });
  assert(startedProject.kind === "success", "sandbox project starts through the handler");
  if (startedProject.kind !== "success") return;
  const missingVerification = await handlers.completeProject(startedProject.value.id);
  assert(missingVerification.kind === "rollback-required" && missingVerification.value.failedCriteria[0] === "Evidence is complete", "failed verification maps to rollback-required with safety context");
  const reviewer: ReviewActor = { id: "reviewer-1", role: "reviewer" };
  const item = await queue.enqueue({ id: "review-item", learnerId, target: { kind: "project", projectRunId: startedProject.value.id }, rubricVersion: version, sourceIds: [sourceId], reason: "Manual review", createdAt: clock.now() });
  assert(item.ok, "review item is queued for decision test");
  await reviewService.claim(reviewer, "review-item", 60_000);
  const decision = await handlers.decideReview(reviewer, "review-item", "incorrect", "correct", "Evidence verified by reviewer.");
  assert(decision.kind === "success" && decision.value.result === "correct", "review decisions are exposed through a typed handler");
})();
