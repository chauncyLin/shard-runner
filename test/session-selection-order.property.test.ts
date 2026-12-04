import * as fc from "fast-check";
import {
  SessionOrchestrator,
  ids,
  type KnowledgeBaseSnapshot,
  type LearnerProfile,
  type LearningUnit,
  type ReviewActivity,
} from "../src/domain/index.js";
import {
  InMemoryKnowledgeBaseRepository,
  InMemoryLearnerProfileRepository,
  InMemoryReviewActivityRepository,
} from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

type SelectedAvailability = "none" | "assessable" | "without-question";

interface SessionSelectionCase {
  readonly versionSuffix: string;
  readonly selectedAvailability: SelectedAvailability;
  readonly hasScheduledReviewQuestion: boolean;
  readonly hasProfileQuestion: boolean;
}

const selectionCase = fc.record({
  versionSuffix: fc.stringMatching(/^[a-z0-9]{1,20}$/),
  selectedAvailability: fc.constantFrom<SelectedAvailability>("none", "assessable", "without-question"),
  hasScheduledReviewQuestion: fc.boolean(),
  hasProfileQuestion: fc.boolean(),
});

const createUnit = (
  id: ReturnType<typeof ids.learningUnit>,
  questionId: ReturnType<typeof ids.question>,
  hasQuestion: boolean,
  version: ReturnType<typeof ids.contentVersion>,
  domainId: ReturnType<typeof ids.knowledgeDomain>,
): LearningUnit => ({
  id,
  topic: `Topic ${id}`,
  objective: "Learn the topic",
  learningContent: "Learning content",
  sourceIds: [],
  contentVersion: version,
  prerequisiteUnitIds: [],
  questionIds: hasQuestion ? [questionId] : [],
  scenarioIds: [],
  capabilityTags: [],
  safetyNotes: [],
  specialization: "general",
  domainIds: [domainId],
});

const createSnapshot = (testCase: SessionSelectionCase): KnowledgeBaseSnapshot => {
  const version = ids.contentVersion(`session-version-${testCase.versionSuffix}`);
  const domainId = ids.knowledgeDomain(`session-domain-${testCase.versionSuffix}`);
  const selectedUnitId = ids.learningUnit(`selected-${testCase.versionSuffix}`);
  const reviewUnitId = ids.learningUnit(`review-${testCase.versionSuffix}`);
  const profileUnitId = ids.learningUnit(`profile-${testCase.versionSuffix}`);
  const selectedQuestionId = ids.question(`selected-question-${testCase.versionSuffix}`);
  const reviewQuestionId = ids.question(`review-question-${testCase.versionSuffix}`);
  const profileQuestionId = ids.question(`profile-question-${testCase.versionSuffix}`);
  const selectedHasQuestion = testCase.selectedAvailability === "assessable";
  const units = [
    createUnit(selectedUnitId, selectedQuestionId, selectedHasQuestion, version, domainId),
    createUnit(reviewUnitId, reviewQuestionId, testCase.hasScheduledReviewQuestion, version, domainId),
    createUnit(profileUnitId, profileQuestionId, testCase.hasProfileQuestion, version, domainId),
  ];
  const questions = units.flatMap((unit) => unit.questionIds.map((id) => ({
    id,
    unitId: unit.id,
    kind: "multiple-choice" as const,
    prompt: `Question for ${unit.id}`,
    options: [{ id: "answer", text: "Answer" }],
    answerRule: { kind: "multiple-choice" as const, correctOptionIds: ["answer"] as [string, ...string[]], selectionMode: "exact-set" as const },
    feedback: { correct: "Correct", incorrect: "Incorrect", incomplete: "Incomplete", nextLearningAction: "Continue learning" },
    contentVersion: version,
  })));

  return {
    id: ids.knowledgeBase(`session-catalog-${testCase.versionSuffix}`),
    contentVersion: version,
    status: "published",
    publishedAt: "2025-01-01T00:00:00.000Z",
    domains: [
      {
        id: domainId,
        name: "linux-operations",
        description: "Session selection test domain",
        unitIds: units.map((unit) => unit.id),
      },
    ],
    units,
    prerequisiteEdges: [],
    sources: [],
    questions,
    sourceIds: [],
    questionIds: questions.map((question) => question.id),
    scenarioIds: [],
    projectIds: [],
  };
};

const createProfile = (snapshot: KnowledgeBaseSnapshot): LearnerProfile => ({
  learnerId: ids.learner(`learner-${snapshot.contentVersion}`),
  activeContentVersion: snapshot.contentVersion,
  completedUnitIds: [snapshot.units[2]!.id],
  evaluationIds: [],
  competencyIds: [],
  reviewIds: [],
  completedProjectRunIds: [],
});

const createReview = (snapshot: KnowledgeBaseSnapshot): ReviewActivity => ({
  id: ids.reviewActivity(`review-${snapshot.contentVersion}`),
  learnerId: ids.learner(`learner-${snapshot.contentVersion}`),
  unitId: snapshot.units[1]!.id,
  sourceCompetencyId: ids.competencyAssessment(`competency-${snapshot.contentVersion}`),
  status: "scheduled",
  scheduledAt: "2025-01-01T00:00:00.000Z",
  contentVersion: snapshot.contentVersion,
});

/**
 * Property 6: Session selection follows the required priority order.
 * **Validates: Requirements 6.2, 6.3, 6.4, 6.5**
 */
export const sessionSelectionOrderProperty = async (): Promise<void> => {
  await fc.assert(
    fc.asyncProperty(selectionCase, async (testCase) => {
      const snapshot = createSnapshot(testCase);
      const profile = createProfile(snapshot);
      const knowledgeBases = new InMemoryKnowledgeBaseRepository();
      const saved = await knowledgeBases.savePublished(snapshot);
      assert(saved.ok, "published session snapshot is available");
      const learnerProfiles = new InMemoryLearnerProfileRepository();
      await learnerProfiles.save(profile);
      const reviews = testCase.hasScheduledReviewQuestion ? [createReview(snapshot)] : [];
      const sessions = new SessionOrchestrator({
        knowledgeBases,
        learnerProfiles,
        reviewActivities: new InMemoryReviewActivityRepository(reviews),
      });
      const selectedUnitId = snapshot.units[0]!.id;
      const result = testCase.selectedAvailability === "none"
        ? await sessions.startSession(profile.learnerId, snapshot.contentVersion)
        : await sessions.startSession(profile.learnerId, snapshot.contentVersion, selectedUnitId);

      assert(result.ok, "session selection succeeds for published content");
      if (!result.ok) return;
      assert(result.value.contentVersion === snapshot.contentVersion, "the presentation remains pinned to the requested content version");

      if (testCase.selectedAvailability === "assessable") {
        assert(result.value.kind === "question" && result.value.source === "selected-unit" && result.value.learningUnit.id === selectedUnitId, "an assessable selected unit takes priority over reviews and profile units");
      } else if (testCase.selectedAvailability === "without-question") {
        assert(result.value.kind === "no-activity" && result.value.reason === "selected-unit-has-no-question", "an explicitly selected unit without a question does not fall back");
      } else if (testCase.hasScheduledReviewQuestion) {
        assert(result.value.kind === "question" && result.value.source === "scheduled-review" && result.value.learningUnit.id === snapshot.units[1]!.id, "a scheduled review takes priority over a profile unit");
      } else if (testCase.hasProfileQuestion) {
        assert(result.value.kind === "question" && result.value.source === "profile-unit" && result.value.learningUnit.id === snapshot.units[2]!.id, "an assessable profile unit is selected when no review is available");
      } else {
        assert(result.value.kind === "no-activity" && result.value.reason === "no-assessable-unit-available", "no assessable unit returns no activity");
      }
    }),
    { numRuns: 100 },
  );
};

void sessionSelectionOrderProperty();
