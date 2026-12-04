import { PracticeProjectService } from "../src/domain/project.js";
import { ids } from "../src/domain/identifiers.js";
import { InMemoryLearnerProfileRepository, InMemoryProjectRunRepository, InMemoryReviewQueueRepository } from "../src/testing/in-memory-repositories.js";
import type { PracticeProject } from "../src/domain/project.js";
import type { LearnerProfile } from "../src/domain/learner.js";
import type { SafetyPlan } from "../src/domain/safety.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const version = ids.contentVersion("project-v1");
const learner = ids.learner("project-learner");
const project: PracticeProject = {
  id: ids.practiceProject("project-1"), title: "Sandbox project", referencedUnitIds: [ids.learningUnit("unit-1")], referencedQuestionIds: [], referencedScenarioIds: [], referencedSourceIds: [ids.sourceRecord("source-1")],
  objective: "Practice safe verification", inputEnvironmentOrSymptom: "Synthetic failure", requiredArtifactTypes: ["diagnosis-report", "rollback-record"],
  verificationCriteria: ["service is restored"], safetyRequirements: ["Use a sandbox"], rollbackRequirements: ["Document rollback"], contentVersion: version,
};
const profile: LearnerProfile = { learnerId: learner, activeContentVersion: version, completedUnitIds: [], evaluationIds: [], competencyIds: [], reviewIds: [], completedProjectRunIds: [] };
const safetyPlan: SafetyPlan = {
  environment: { kind: "sandbox", identifier: "lab-1", verified: true, approvedScopes: ["namespace/demo"] }, targetScope: "namespace/demo",
  requestedPrivileges: ["least-privilege"], commandPlan: [], dryRun: true, boundedTargets: true, verificationPlan: "Inspect synthetic service health", rollbackEvidence: "Restore the fixture",
};

const createService = async (): Promise<{ service: PracticeProjectService; profiles: InMemoryLearnerProfileRepository; reviews: InMemoryReviewQueueRepository }> => {
  const profiles = new InMemoryLearnerProfileRepository();
  await profiles.save(profile);
  const reviews = new InMemoryReviewQueueRepository();
  let next = 0;
  return {
    service: new PracticeProjectService({ projectRepository: new InMemoryProjectRunRepository(), learnerProfiles: profiles, reviewQueue: reviews, findProject: async (id) => id === project.id ? project : undefined, clock: { now: () => ids.timestamp("2025-03-01T00:00:00.000Z") }, ids: { next: (namespace) => `${namespace}-${++next}` }, minimumConfidence: 0.8 }),
    profiles, reviews,
  };
};

const addRequiredArtifacts = async (service: PracticeProjectService, runId: ReturnType<typeof ids.projectRun>): Promise<readonly string[]> => {
  const diagnosis = await service.submitArtifact(runId, { type: "diagnosis-report", contentOrReference: "token=secret diagnosis" });
  const rollback = await service.submitArtifact(runId, { type: "rollback-record", contentOrReference: "restored synthetic configuration" });
  assert(diagnosis.ok && rollback.ok, "required sandbox artifacts are accepted");
  if (!diagnosis.ok || !rollback.ok) throw new Error("unreachable");
  assert(diagnosis.value.redactionStatus === "redacted" && !diagnosis.value.contentOrReference.includes("secret") && diagnosis.value.checksum.length > 0, "stored artifacts are redacted and checksummed");
  return [diagnosis.value.id, rollback.value.id];
};

/** Validates: Requirements 9.15, 9.16, 9.17 */
export const projectWorkflowExamples = async (): Promise<void> => {
  {
    const { service, profiles } = await createService();
    const unsafeStart = await service.startProject(learner, project.id, { ...safetyPlan, environment: { ...safetyPlan.environment, kind: "production" } });
    const scopeFreeStart = await service.startProject(learner, project.id, { ...safetyPlan, targetScope: "" });
    assert(!unsafeStart.ok && !scopeFreeStart.ok, "production declarations and missing target scopes are rejected before artifacts can be accepted");
    const started = await service.startProject(learner, project.id, safetyPlan);
    assert(started.ok, "verified sandbox scope starts a project run");
    if (!started.ok) throw new Error("unreachable");
    const artifactIds = await addRequiredArtifacts(service, started.value.id);
    const verified = await service.verifyProject(started.value.id, [{ criterion: "service is restored", status: "passed", evidenceArtifactIds: artifactIds as readonly ReturnType<typeof ids.projectArtifact>[], aiEvidenceSafe: true, confidence: 1 }]);
    assert(verified.ok, "artifact-backed verification is persisted");
    const completed = await service.completeProject(started.value.id, { aiEvidenceSafe: true, confidence: 1 });
    assert(completed.ok && completed.value.kind === "completed" && completed.value.run.completedAt !== undefined, "successful verification completes with timestamp");
    const savedProfile = await profiles.get(learner, version);
    assert(savedProfile.ok && savedProfile.value.completedProjectRunIds.includes(started.value.id), "completion is projected into the learner profile");
  }
  {
    const { service } = await createService();
    const started = await service.startProject(learner, project.id, safetyPlan);
    if (!started.ok) throw new Error("unreachable");
    const artifactIds = await addRequiredArtifacts(service, started.value.id);
    await service.verifyProject(started.value.id, [{ criterion: "service is restored", status: "failed", evidenceArtifactIds: artifactIds as readonly ReturnType<typeof ids.projectArtifact>[], aiEvidenceSafe: true, confidence: 1 }]);
    const completion = await service.completeProject(started.value.id);
    assert(completion.ok && completion.value.kind === "rollback-required" && completion.value.failedCriteria.includes("service is restored") && completion.value.rollbackRequirements.length > 0, "failed criteria block completion and disclose rollback requirements");
  }
  {
    const { service, reviews } = await createService();
    const started = await service.startProject(learner, project.id, safetyPlan);
    if (!started.ok) throw new Error("unreachable");
    const diagnosis = await service.submitArtifact(started.value.id, { type: "diagnosis-report", contentOrReference: "safe evidence" });
    if (!diagnosis.ok) throw new Error("unreachable");
    await service.verifyProject(started.value.id, [{ criterion: "service is restored", status: "passed", evidenceArtifactIds: [diagnosis.value.id], aiEvidenceSafe: true, confidence: 1 }]);
    const review = await service.completeProject(started.value.id, { aiEvidenceSafe: false, confidence: 0.4, appealRequested: true, productionLikeChange: true });
    assert(review.ok && review.value.kind === "human-review-required" && review.value.reasons.some((reason) => reason.includes("rollback evidence")) && review.value.reasons.some((reason) => reason.includes("unsafe")) && review.value.reasons.some((reason) => reason.includes("production-like")) && review.value.reasons.some((reason) => reason.includes("confidence")), "missing rollback evidence, production-like changes, unsafe AI evidence, and low confidence route to human review");
    if (!review.ok || review.value.kind !== "human-review-required") throw new Error("unreachable");
    const queued = await reviews.get("project-review-3");
    assert(queued.ok && queued.value.appealRequestedAt !== undefined, "appeals are retained in the human-review queue");
  }
};

void projectWorkflowExamples();
