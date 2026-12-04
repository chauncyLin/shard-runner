import { SessionOrchestrator, ids, type KnowledgeBaseSnapshot, type LearnerProfile, type ReviewActivity } from "../src/domain/index.js";
import { InMemoryKnowledgeBaseRepository, InMemoryLearnerProfileRepository, InMemoryReviewActivityRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const version = ids.contentVersion("session-v1");
const learnerId = ids.learner("learner-1");
const domainId = ids.knowledgeDomain("linux-operations");
const selectedUnitId = ids.learningUnit("selected");
const reviewUnitId = ids.learningUnit("review");
const profileUnitId = ids.learningUnit("profile");
const readingOnlyUnitId = ids.learningUnit("reading-only");

const snapshot: KnowledgeBaseSnapshot = {
  id: ids.knowledgeBase("session-catalog"), contentVersion: version, status: "published", publishedAt: "2025-01-01T00:00:00.000Z",
  domains: [{ id: domainId, name: "linux-operations", description: "Linux learning", unitIds: [selectedUnitId, reviewUnitId, profileUnitId, readingOnlyUnitId] },
    { id: ids.knowledgeDomain("storage-layer"), name: "storage-layer", description: "Storage learning", unitIds: [] },
    { id: ids.knowledgeDomain("compute-layer"), name: "compute-layer", description: "Compute learning", unitIds: [] },
    { id: ids.knowledgeDomain("component-layer"), name: "component-layer", description: "Component learning", unitIds: [] },
    { id: ids.knowledgeDomain("stability-assurance"), name: "stability-assurance", description: "Stability learning", unitIds: [] },
    { id: ids.knowledgeDomain("ai-capability"), name: "ai-capability", description: "AI learning", unitIds: [] }],
  units: [selectedUnitId, reviewUnitId, profileUnitId, readingOnlyUnitId].map((id, index) => ({
    id, topic: `Topic ${index}`, objective: "Learn", learningContent: "Read", sourceIds: [], contentVersion: version,
    prerequisiteUnitIds: [], questionIds: id === readingOnlyUnitId ? [] : [ids.question(`question-${index}`)], scenarioIds: [],
    capabilityTags: [], safetyNotes: [], specialization: "general" as const, domainIds: [domainId] as const,
  })),
  prerequisiteEdges: [], sources: [],
  questions: [selectedUnitId, reviewUnitId, profileUnitId].map((unitId, index) => ({
    id: ids.question(`question-${index}`), unitId, kind: "multiple-choice" as const, prompt: `Question ${index}`,
    options: [{ id: "a", text: "A" }], answerRule: { kind: "multiple-choice" as const, correctOptionIds: ["a"] as const, selectionMode: "exact-set" as const },
    feedback: { correct: "Correct", incorrect: "Incorrect", incomplete: "Incomplete", nextLearningAction: "Review" }, contentVersion: version,
  })),
  sourceIds: [], questionIds: [ids.question("question-0"), ids.question("question-1"), ids.question("question-2")], scenarioIds: [], projectIds: [],
};

const profile = (unitIds: readonly typeof profileUnitId[]): LearnerProfile => ({
  learnerId, activeContentVersion: version, completedUnitIds: unitIds, evaluationIds: [], competencyIds: [], reviewIds: [], completedProjectRunIds: [],
});

const scheduledReview: ReviewActivity = {
  id: ids.reviewActivity("review-1"), learnerId, unitId: reviewUnitId, sourceCompetencyId: ids.competencyAssessment("competency-1"),
  status: "scheduled", scheduledAt: "2025-01-01T00:00:00.000Z", contentVersion: version,
};

const createSession = async (unitIds: readonly typeof profileUnitId[] = [profileUnitId], reviews: readonly ReviewActivity[] = [scheduledReview]): Promise<SessionOrchestrator> => {
  const knowledgeBases = new InMemoryKnowledgeBaseRepository();
  await knowledgeBases.savePublished(snapshot);
  const learnerProfiles = new InMemoryLearnerProfileRepository();
  await learnerProfiles.save(profile(unitIds));
  return new SessionOrchestrator({ knowledgeBases, learnerProfiles, reviewActivities: new InMemoryReviewActivityRepository(reviews) });
};

export const learningSessionExamples = async (): Promise<void> => {
  const prioritySession = await createSession();
  const selected = await prioritySession.startSession(learnerId, version, selectedUnitId);
  assert(selected.ok && selected.value.kind === "question" && selected.value.source === "selected-unit" && selected.value.learningUnit.id === selectedUnitId, "an assessable selected unit takes priority");

  const explicitReading = await prioritySession.startSession(learnerId, version, readingOnlyUnitId);
  assert(explicitReading.ok && explicitReading.value.kind === "no-activity" && explicitReading.value.reason === "selected-unit-has-no-question", "an explicitly selected unit without a question does not fall back");

  const review = await prioritySession.startSession(learnerId, version);
  assert(review.ok && review.value.kind === "question" && review.value.source === "scheduled-review" && review.value.learningUnit.id === reviewUnitId, "a scheduled review takes priority over profile units");

  const profileSession = await createSession([profileUnitId], []);
  const profileQuestion = await profileSession.startSession(learnerId, version);
  assert(profileQuestion.ok && profileQuestion.value.kind === "question" && profileQuestion.value.source === "profile-unit" && profileQuestion.value.learningUnit.id === profileUnitId, "an assessable profile unit is selected when no review is scheduled");

  const noActivitySession = await createSession([], []);
  const noActivity = await noActivitySession.startSession(learnerId, version);
  assert(noActivity.ok && noActivity.value.kind === "no-activity" && noActivity.value.reason === "no-assessable-unit-available", "no available unit returns no activity without an evaluation");

  const unknownUnit = await prioritySession.startSession(learnerId, version, ids.learningUnit("unknown"));
  const unknownVersion = await prioritySession.startSession(learnerId, ids.contentVersion("unpublished"));
  assert(!unknownUnit.ok && unknownUnit.error.kind === "unavailable", "an unknown selected unit is rejected");
  assert(!unknownVersion.ok && unknownVersion.error.kind === "not-found", "an unpublished content version is rejected");
};

void learningSessionExamples();
