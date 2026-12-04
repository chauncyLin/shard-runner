import * as fc from "fast-check";
import {
  EvaluationRecordingService,
  LearnerProgressService,
  ids,
  type CompetencyAssessment,
  type EvaluationEvent,
  type EvaluationResult,
  type KnowledgeBaseSnapshot,
  type LearnerProfile,
  type ReviewActivity,
} from "../src/domain/index.js";
import {
  InMemoryCompetencyAssessmentRepository,
  InMemoryKnowledgeBaseRepository,
  InMemoryLearnerEvaluationStore,
  InMemoryLearnerProfileRepository,
  InMemoryReviewActivityRepository,
} from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const identifier = fc.stringMatching(/^[a-z][a-z0-9]{0,16}$/);
const result = fc.constantFrom<EvaluationResult>("correct", "incorrect", "incomplete");

const profile = (
  learnerId: LearnerProfile["learnerId"],
  version: LearnerProfile["activeContentVersion"],
  completedUnitId: LearnerProfile["completedUnitIds"][number],
): LearnerProfile => ({
  learnerId,
  activeContentVersion: version,
  completedUnitIds: [completedUnitId],
  evaluationIds: [],
  competencyIds: [],
  reviewIds: [],
  completedProjectRunIds: [],
});

/**
 * Property 12: Recorded evaluations and progress are complete projections.
 * **Validates: Requirements 7.1, 7.5**
 */
export const evaluationLedgerAndProgressProjectionProperty = async (): Promise<void> => {
  await fc.assert(
    fc.asyncProperty(identifier, result, fc.boolean(), async (suffix, evaluationResult, responseRedacted) => {
      const version = ids.contentVersion(`version-${suffix}`);
      const learnerId = ids.learner(`learner-${suffix}`);
      const otherLearnerId = ids.learner(`other-learner-${suffix}`);
      const prerequisiteUnitId = ids.learningUnit(`prerequisite-${suffix}`);
      const completedUnitId = ids.learningUnit(`completed-${suffix}`);
      const questionId = ids.question(`question-${suffix}`);
      const event: EvaluationEvent = {
        id: ids.evaluationEvent(`evaluation-${suffix}`),
        learnerId,
        response: `response-${suffix}`,
        responseRedacted,
        questionId,
        unitId: completedUnitId,
        validity: "valid",
        result: evaluationResult,
        evaluator: { type: "rule", version: "rules-v1" },
        feedback: `feedback-${suffix}`,
        completedAt: "2025-01-01T00:00:00.000Z",
        contentVersion: version,
      };
      const learnerProfile = profile(learnerId, version, completedUnitId);
      const store = new InMemoryLearnerEvaluationStore();
      const recorder = new EvaluationRecordingService({ store });

      const invalid = await recorder.record(
        { ...event, id: ids.evaluationEvent(`invalid-${suffix}`), validity: "invalid" },
        learnerProfile,
        ids.idempotencyKey(`invalid-${suffix}`),
      );
      assert(!invalid.ok, "invalid evaluations are not recorded");
      assert(store.eventCount() === 0, "invalid evaluations leave the immutable ledger unchanged");

      const recorded = await recorder.record(event, learnerProfile, ids.idempotencyKey(`record-${suffix}`));
      assert(recorded.ok, "valid evaluations are recorded");
      if (!recorded.ok) return;
      assert(!recorded.value.replayed, "the first valid evaluation write is not a replay");
      assert(JSON.stringify(recorded.value.event) === JSON.stringify(event), "the immutable ledger retains every evaluation audit field");
      assert(recorded.value.profile.evaluationIds.length === 1 && recorded.value.profile.evaluationIds[0] === event.id, "the learner profile projects the recorded evaluation identifier");

      const retried = await recorder.record(
        { ...event, response: `changed-response-${suffix}` },
        learnerProfile,
        ids.idempotencyKey(`record-${suffix}`),
      );
      assert(retried.ok && retried.value.replayed, "a duplicate idempotency key replays the original evaluation");
      if (!retried.ok) return;
      assert(retried.value.event.response === event.response, "an idempotent retry cannot alter the stored evaluation");
      assert(store.eventCount() === 1, "an idempotent retry cannot append a second event");

      const snapshot: KnowledgeBaseSnapshot = {
        id: ids.knowledgeBase(`catalog-${suffix}`),
        contentVersion: version,
        status: "published",
        publishedAt: "2025-01-01T00:00:00.000Z",
        domains: [],
        units: [
          {
            id: prerequisiteUnitId, topic: "Prerequisite", objective: "Learn prerequisite", learningContent: "Synthetic content",
            sourceIds: [], contentVersion: version, prerequisiteUnitIds: [], questionIds: [], scenarioIds: [], capabilityTags: [], safetyNotes: [],
            specialization: "general", domainIds: [ids.knowledgeDomain("linux-operations")],
          },
          {
            id: completedUnitId, topic: "Completed", objective: "Apply prerequisite", learningContent: "Synthetic content",
            sourceIds: [], contentVersion: version, prerequisiteUnitIds: [prerequisiteUnitId], questionIds: [questionId], scenarioIds: [], capabilityTags: [], safetyNotes: [],
            specialization: "general", domainIds: [ids.knowledgeDomain("linux-operations")],
          },
        ],
        prerequisiteEdges: [{ fromUnitId: prerequisiteUnitId, toUnitId: completedUnitId }],
        sources: [], questions: [], sourceIds: [], questionIds: [], scenarioIds: [], projectIds: [],
      };
      const competency: CompetencyAssessment = {
        id: ids.competencyAssessment(`competency-${suffix}`), learnerId, unitId: completedUnitId,
        evaluatedQuestionIds: [questionId], correctQuestionCount: evaluationResult === "correct" ? 1 : 0, evaluatedQuestionCount: 1,
        score: evaluationResult === "correct" ? 100 : 0, assessedAt: event.completedAt, contentVersion: version,
      };
      const review: ReviewActivity = {
        id: ids.reviewActivity(`review-${suffix}`), learnerId, unitId: prerequisiteUnitId, sourceCompetencyId: competency.id,
        status: "scheduled", scheduledAt: event.completedAt, contentVersion: version,
      };
      const catalog = new InMemoryKnowledgeBaseRepository();
      const profiles = new InMemoryLearnerProfileRepository();
      await catalog.savePublished(snapshot);
      await profiles.save(recorded.value.profile);
      await profiles.save(profile(otherLearnerId, version, prerequisiteUnitId));
      const progress = new LearnerProgressService({
        knowledgeBases: catalog,
        learnerProfiles: profiles,
        competencies: new InMemoryCompetencyAssessmentRepository([competency]),
        reviewActivities: new InMemoryReviewActivityRepository([review]),
      });

      const view = await progress.getProgress(learnerId, version);
      assert(view.ok, "a progress view is available for the requested learner and version");
      if (!view.ok) return;
      assert(view.value.learnerId === learnerId && view.value.contentVersion === version, "progress remains pinned to the requested learner and content version");
      assert(view.value.completedUnitIds.includes(completedUnitId), "progress exposes completed learning units");
      assert(view.value.uncompletedPrerequisiteUnitIds.includes(prerequisiteUnitId), "progress exposes incomplete prerequisites");
      assert(view.value.competencyAssessments.some((assessment) => assessment.id === competency.id && assessment.unitId === completedUnitId), "progress exposes recorded competency assessments with their units");
      assert(view.value.scheduledReviewActivities.some((activity) => activity.id === review.id && activity.unitId === prerequisiteUnitId), "progress exposes scheduled reviews with their units");

      const otherView = await progress.getProgress(otherLearnerId, version);
      assert(otherView.ok, "a separate learner can retrieve an isolated progress view");
      if (!otherView.ok) return;
      assert(!otherView.value.completedUnitIds.includes(completedUnitId), "one learner cannot see another learner's completed units");
      assert(otherView.value.competencyAssessments.length === 0 && otherView.value.scheduledReviewActivities.length === 0, "one learner cannot see another learner's competency or review records");
    }),
    { numRuns: 100 },
  );
};

void evaluationLedgerAndProgressProjectionProperty();
