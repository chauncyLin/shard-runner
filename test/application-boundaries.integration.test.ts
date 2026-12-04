import { ids, type EvaluationEvent, type LearnerProfile } from "../src/domain/index.js";
import { InMemoryLearnerEvaluationStore } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };
const version = ids.contentVersion("boundary-v1");
const learnerId = ids.learner("boundary-learner");
const eventId = ids.evaluationEvent("boundary-event");
const profile: LearnerProfile = {
  learnerId, activeContentVersion: version, completedUnitIds: [], evaluationIds: [], competencyIds: [], reviewIds: [], completedProjectRunIds: [],
};
const event: EvaluationEvent = {
  id: eventId, learnerId, response: "synthetic answer", responseRedacted: false,
  questionId: ids.question("boundary-question"), unitId: ids.learningUnit("boundary-unit"), validity: "valid", result: "correct",
  evaluator: { type: "rule", version: "test" }, feedback: "Synthetic feedback.", completedAt: "2025-03-03T00:00:00.000Z", contentVersion: version,
};

/** Validates: Requirements 6.10, 7.1 */
void (async () => {
  const store = new InMemoryLearnerEvaluationStore();
  const key = ids.idempotencyKey("boundary-attempt");
  const first = await store.append(event, profile, key);
  assert(first.ok && !first.value.replayed, "the initial valid evaluation atomically stores its event and learner projection");
  assert(store.eventCount() === 1, "the atomic store contains one evaluation event after the initial append");
  const persisted = await store.getProfile(learnerId, version);
  assert(persisted.ok && persisted.value.evaluationIds.length === 1 && persisted.value.evaluationIds[0] === eventId, "the profile projection references the persisted evaluation in the same outcome");

  const replay = await store.append({ ...event, id: ids.evaluationEvent("retry-event") }, profile, key);
  assert(replay.ok && replay.value.replayed && replay.value.value.event.id === eventId, "a duplicate submission returns the original atomic outcome");
  assert(store.eventCount() === 1, "a duplicate retry cannot append a second evaluation event");

  const invalid = await store.append({ ...event, id: ids.evaluationEvent("invalid-event"), validity: "invalid" }, profile, ids.idempotencyKey("invalid-attempt"));
  assert(!invalid.ok && store.eventCount() === 1, "an invalid submission leaves the evaluation ledger and learner projection unchanged");
})();
