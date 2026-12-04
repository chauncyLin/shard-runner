import {
  HumanReviewService,
  ids,
  type Clock,
  type IdGenerator,
  type ProjectArtifact,
  type ReviewActor,
} from "../src/domain/index.js";
import { InMemoryReviewQueueRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const learner = ids.learner("learner-a");
const actors = {
  author: { id: "author-a", role: "author" },
  learner: { id: learner, role: "learner" },
  anotherLearner: { id: "learner-b", role: "learner" },
  reviewerOne: { id: "reviewer-1", role: "reviewer" },
  reviewerTwo: { id: "reviewer-2", role: "reviewer" },
  administrator: { id: "admin-1", role: "administrator" },
} as const satisfies Record<string, ReviewActor>;

const artifact: ProjectArtifact = {
  id: ids.projectArtifact("artifact-1"), type: "diagnosis-report", contentOrReference: "token=secret-value production-cluster evidence",
  checksum: ids.checksum("checksum"), producer: learner, createdAt: "2025-02-01T00:00:00.000Z", redactionStatus: "unredacted",
};

const createService = (): { service: HumanReviewService; queue: InMemoryReviewQueueRepository; advance: () => void } => {
  const queue = new InMemoryReviewQueueRepository();
  let now = "2025-02-01T00:00:00.000Z";
  let next = 0;
  const clock: Clock = { now: () => ids.timestamp(now) };
  const idsGenerator: IdGenerator = { next: (namespace) => `${namespace}-${++next}` };
  return {
    queue,
    advance: () => { now = "2025-02-01T00:01:01.000Z"; },
    service: new HumanReviewService({
      queue, clock, ids: idsGenerator,
      findProjectArtifacts: async () => [artifact],
      findSources: async (sourceIds) => sourceIds.map((id) => ({ id, title: "Synthetic source", url: ids.url("https://example.test/source"), versionOrPublicationDate: "v1", retrievedAt: "2025-01-01T00:00:00.000Z", supportedUnitIds: [], supportedProjectIds: [], contentVersion: ids.contentVersion("v1") })),
      findEvents: async () => [{ id: ids.evaluationEvent("event-1"), learnerId: learner, response: "response", responseRedacted: false, questionId: ids.question("q1"), unitId: ids.learningUnit("unit-1"), validity: "valid", result: "incorrect", evaluator: { type: "ai", version: "v1" }, feedback: "review", completedAt: "2025-02-01T00:00:00.000Z", contentVersion: ids.contentVersion("v1") }],
    }),
  };
};

const verifiesQueueClaimsViewsAndOverrides = async (): Promise<void> => {
  const { service, queue, advance } = createService();
  const created = await service.enqueue(actors.author, { learnerId: learner, target: { kind: "project", projectRunId: ids.projectRun("run-1") }, rubricVersion: "rubric-v1", sourceIds: [ids.sourceRecord("source-1")], reason: "verification failed" });
  assert(created.ok, "an author can route a project to human review");
  if (!created.ok) return;

  const claim = await service.claim(actors.reviewerOne, created.value.id, 60_000);
  assert(claim.ok && claim.value.claimedBy === actors.reviewerOne.id, "a reviewer claims an item for a bounded interval");
  const concurrent = await service.claim(actors.reviewerTwo, created.value.id, 60_000);
  assert(!concurrent.ok && concurrent.error.kind === "conflict", "a concurrent reviewer cannot replace an active claim");
  const readOnly = await service.view(actors.reviewerTwo, created.value.id);
  assert(readOnly.ok && readOnly.value.readOnly, "a contending reviewer receives a read-only view");
  assert(readOnly.ok && Boolean(readOnly.value.artifacts[0]?.displayContent.includes("[REDACTED]")), "review display redacts artifact secrets");
  assert(readOnly.ok && readOnly.value.sources.length === 1 && readOnly.value.events.length === 1, "the review view includes artifacts, rubric sources, and events");

  const appeal = await service.requestAppeal(actors.learner, created.value.id);
  assert(appeal.ok && appeal.value.appealRequestedAt !== undefined, "a learner can route their own work through appeal review");
  const forbiddenAppeal = await service.requestAppeal(actors.anotherLearner, created.value.id);
  assert(!forbiddenAppeal.ok && forbiddenAppeal.error.kind === "forbidden", "learners cannot appeal another learner's work");
  const forbiddenView = await service.view(actors.anotherLearner, created.value.id);
  assert(!forbiddenView.ok && forbiddenView.error.kind === "forbidden", "learner artifacts and progress are isolated from other learners");

  const release = await service.release(actors.reviewerOne, created.value.id);
  assert(release.ok && release.value.claimedBy === undefined, "the claiming reviewer can release a claim");
  const secondClaim = await service.claim(actors.reviewerTwo, created.value.id, 1);
  assert(secondClaim.ok, "a released item can be claimed by another reviewer");
  advance();
  const timedOutClaim = await service.claim(actors.reviewerOne, created.value.id, 60_000);
  assert(timedOutClaim.ok && timedOutClaim.value.claimedBy === actors.reviewerOne.id, "an expired claim can be replaced");

  const override = await service.override(actors.reviewerOne, created.value.id, "incorrect", "correct", "The rubric evidence supports the submitted result.");
  assert(override.ok && override.value.reviewerId === actors.reviewerOne.id && override.value.decidedAt.length > 0, "an override records reviewer, timestamp, rationale, and result");
  const overrides = await queue.listOverrides(created.value.id);
  assert(overrides.length === 1 && overrides[0]?.priorResult === "incorrect", "overrides append without replacing the original decision");
};

const verifiesRoleDenials = async (): Promise<void> => {
  const { service } = createService();
  const deniedQueue = await service.enqueue(actors.learner, { learnerId: learner, target: { kind: "evaluation", evaluationId: ids.evaluationEvent("event-2") }, rubricVersion: "r1", sourceIds: [], reason: "appeal" });
  assert(!deniedQueue.ok && deniedQueue.error.kind === "forbidden", "learners cannot create review queue items directly");
};

void (async () => { await verifiesQueueClaimsViewsAndOverrides(); await verifiesRoleDenials(); })();
