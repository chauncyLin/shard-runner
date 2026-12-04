import { HumanReviewService, enforceSafetyPolicy, ids, redactArtifactForDisplay, type ReviewActor, type SafetyPlan } from "../src/domain/index.js";
import { InMemoryReviewQueueRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };
const learnerId = ids.learner("security-learner");
const safePlan: SafetyPlan = { environment: { kind: "sandbox", identifier: "synthetic-lab", verified: true, approvedScopes: ["namespace:exercise"] }, targetScope: "namespace:exercise", requestedPrivileges: ["least-privilege"], commandPlan: ["inspect synthetic evidence"], dryRun: true, boundedTargets: true, verificationPlan: "Compare synthetic results.", rollbackEvidence: "Restore the fixture." };
const actors = { author: { id: "author", role: "author" }, reviewer: { id: "reviewer", role: "reviewer" }, otherLearner: { id: "other", role: "learner" } } as const satisfies Record<string, ReviewActor>;

/** Validates: Requirements 6.8, 7.1, 9.17 */
void (async () => {
  const redacted = redactArtifactForDisplay("token=synthetic-secret password=fixture jdbc:postgresql://user:pass@prod-demo.example/training");
  assert(!redacted.includes("synthetic-secret") && !redacted.includes("fixture") && !redacted.includes("prod-demo.example"), "artifact display redacts synthetic credentials and production identifiers");
  assert(enforceSafetyPolicy(safePlan).allowed, "a synthetic verified sandbox plan is accepted without contacting an environment");
  const rejected = enforceSafetyPolicy({ ...safePlan, environment: { ...safePlan.environment, kind: "production" }, commandPlan: ["rm -rf /synthetic-fixture"] });
  assert(!rejected.allowed && rejected.reasons.some((reason) => reason.includes("production")) && rejected.reasons.some((reason) => reason.includes("destructive")), "production and destructive plans are rejected before any execution");

  const queue = new InMemoryReviewQueueRepository();
  const review = new HumanReviewService({ queue, clock: { now: () => ids.timestamp("2025-03-03T00:00:00.000Z") }, ids: { next: (name) => `synthetic-${name}` }, findProjectArtifacts: async () => [], findSources: async () => [], findEvents: async () => [] });
  const enqueued = await review.enqueue(actors.author, { learnerId, target: { kind: "project", projectRunId: ids.projectRun("security-run") }, rubricVersion: "synthetic-rubric", sourceIds: [], reason: "synthetic review" });
  assert(enqueued.ok, "an authorized author can enqueue a synthetic review item");
  if (!enqueued.ok) return;
  const claimed = await review.claim(actors.reviewer, enqueued.value.id, 60_000);
  assert(claimed.ok, "an authorized reviewer claims the item");
  const denied = await review.view(actors.otherLearner, enqueued.value.id);
  assert(!denied.ok && denied.error.kind === "forbidden", "another learner cannot view a learner's artifacts or progress");
})();
