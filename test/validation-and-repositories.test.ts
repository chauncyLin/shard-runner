import { ids } from "../src/domain/identifiers.js";
import { InMemoryEvaluationLedger, InMemoryLearnerEvaluationStore } from "../src/testing/in-memory-repositories.js";
import { validateDate, validateIdempotencyKey, validateUrl } from "../src/domain/validation.js";
import type { EvaluationEvent } from "../src/domain/audit.js";
import type { LearnerProfile } from "../src/domain/learner.js";

const version = ids.contentVersion("v1");
const learner = ids.learner("learner-1");
const event: EvaluationEvent = {
  id: ids.evaluationEvent("event-1"), learnerId: learner, response: "A", responseRedacted: false,
  questionId: ids.question("question-1"), unitId: ids.learningUnit("unit-1"), validity: "valid",
  result: "correct", evaluator: { type: "rule", version: "1" }, feedback: "Correct", completedAt: "2025-01-01T00:00:00.000Z", contentVersion: version,
};
const profile: LearnerProfile = { learnerId: learner, activeContentVersion: version, completedUnitIds: [], evaluationIds: [event.id], competencyIds: [], reviewIds: [], completedProjectRunIds: [] };

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

export const validateUtilitiesExamples = (): void => {
  assert(!validateUrl("ftp://example.test").ok, "non-http URLs are rejected");
  assert(!validateDate("not-a-date", "date").ok, "invalid dates are rejected");
  assert(!validateIdempotencyKey(ids.idempotencyKey(" ")).ok, "blank idempotency keys are rejected");
};

export const repositoryExamples = async (): Promise<void> => {
  const key = ids.idempotencyKey("request-1");
  const ledger = new InMemoryEvaluationLedger();
  const invalid = await ledger.appendWithOutcome(event, ids.idempotencyKey(" "));
  assert(!invalid.ok && ledger.count() === 0, "rejected append does not mutate ledger state");
  const first = await ledger.appendWithOutcome(event, key);
  const retry = await ledger.appendWithOutcome({ ...event, response: "different" }, key);
  assert(first.ok && !first.value.replayed, "first append is recorded");
  assert(retry.ok && retry.value.replayed && retry.value.value.response === "A", "retry returns original outcome");

  const store = new InMemoryLearnerEvaluationStore();
  const rejected = await store.append(event, { ...profile, learnerId: ids.learner("other") }, key);
  assert(!rejected.ok && store.eventCount() === 0, "rejected transaction has no event side effect");
  const committed = await store.append(event, profile, key);
  assert(committed.ok && !committed.value.replayed && store.eventCount() === 1, "valid event and profile projection commit together");
};

void (async () => {
  validateUtilitiesExamples();
  await repositoryExamples();
})();
