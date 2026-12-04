import type { Clock, DomainError, IdGenerator, Result } from "./contracts.js";
import type { ContentVersionId, LearnerId, PracticeProjectId, ProjectArtifactId, ProjectRunId, QuestionId, ScenarioId, SourceRecordId, LearningUnitId } from "./identifiers.js";
import type { LearnerProfile } from "./learner.js";
import type { LearnerProfileRepository, ProjectRunRepository } from "./repositories.js";
import type { HumanReviewItem, ReviewQueueRepository } from "./review.js";
import { redactSensitiveText, enforceSafetyPolicy, type SafetyPlan } from "./safety.js";

export type ProjectArtifactType = "diagnosis-report" | "command-record" | "change-record" | "configuration-record" | "metric-comparison" | "verification-result" | "target-scope-record" | "execution-record" | "evidence-correlation-record" | "alert-rule" | "alert-delivery-result" | "root-cause-record" | "code" | "tests" | "documentation" | "risk-record" | "rollback-record";
export type VerificationStatus = "pending" | "passed" | "failed";
export type RollbackOutcome = "not-required" | "completed" | "required" | "failed";

export interface PracticeProject {
  readonly id: PracticeProjectId;
  readonly title: string;
  readonly referencedUnitIds: readonly LearningUnitId[];
  readonly referencedQuestionIds: readonly QuestionId[];
  readonly referencedScenarioIds: readonly ScenarioId[];
  readonly referencedSourceIds: readonly SourceRecordId[];
  readonly objective: string;
  readonly inputEnvironmentOrSymptom: string;
  readonly requiredArtifactTypes: readonly [ProjectArtifactType, ...ProjectArtifactType[]];
  readonly verificationCriteria: readonly [string, ...string[]];
  readonly safetyRequirements: readonly [string, ...string[]];
  readonly rollbackRequirements: readonly [string, ...string[]];
  readonly contentVersion: ContentVersionId;
}

export interface ProjectArtifact {
  readonly id: ProjectArtifactId;
  readonly type: ProjectArtifactType;
  readonly contentOrReference: string;
  readonly checksum: string;
  readonly producer: LearnerId;
  readonly createdAt: string;
  readonly redactionStatus: "unredacted" | "redacted";
}

export interface VerificationResult {
  readonly criterion: string;
  readonly status: VerificationStatus;
  readonly evidenceArtifactIds: readonly ProjectArtifactId[];
  readonly evaluatedAt: string;
}

export interface ProjectRun {
  readonly id: ProjectRunId;
  readonly learnerId: LearnerId;
  readonly projectId: PracticeProjectId;
  readonly environmentDeclaration: string;
  readonly targetScope: string;
  readonly artifacts: readonly ProjectArtifact[];
  readonly verificationResults: readonly VerificationResult[];
  readonly rollbackOutcome: RollbackOutcome;
  readonly completedAt?: string;
  readonly contentVersion: ContentVersionId;
}


export interface ProjectArtifactSubmission {
  readonly type: ProjectArtifactType;
  readonly contentOrReference: string;
}

export interface ProjectVerificationSubmission {
  readonly criterion: string;
  readonly status: VerificationStatus;
  readonly evidenceArtifactIds: readonly ProjectArtifactId[];
  readonly aiEvidenceSafe: boolean;
  readonly confidence: number;
}

export type ProjectCompletion =
  | Readonly<{ kind: "completed"; run: ProjectRun }>
  | Readonly<{ kind: "rollback-required"; run: ProjectRun; failedCriteria: readonly string[]; safetyRequirements: readonly string[]; rollbackRequirements: readonly string[] }>
  | Readonly<{ kind: "human-review-required"; run: ProjectRun; reasons: readonly string[]; safetyRequirements: readonly string[]; rollbackRequirements: readonly string[] }>;

export interface ProjectWorkflowDependencies {
  readonly projectRepository: ProjectRunRepository;
  readonly learnerProfiles: LearnerProfileRepository;
  readonly reviewQueue: ReviewQueueRepository;
  readonly findProject: (projectId: PracticeProjectId) => Promise<PracticeProject | undefined>;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly minimumConfidence: number;
}

const validation = (field: string, message: string): Result<never, DomainError> => ({ ok: false, error: { kind: "validation", field, message } });
const unavailable = (message: string): Result<never, DomainError> => ({ ok: false, error: { kind: "unavailable", message } });
const hasText = (value: string): boolean => value.trim().length > 0;

/**
 * Records a sandbox-only project exercise. This service only validates and
 * persists supplied evidence; it never executes a learner's command plan.
 */
export class PracticeProjectService {
  public constructor(private readonly dependencies: ProjectWorkflowDependencies) {}

  async startProject(learnerId: LearnerId, projectId: PracticeProjectId, safetyPlan: SafetyPlan): Promise<Result<ProjectRun, DomainError>> {
    const project = await this.dependencies.findProject(projectId);
    if (!project) return unavailable("the requested published practice project is unavailable");
    const safety = enforceSafetyPolicy(safetyPlan);
    if (!safety.allowed) return validation("environmentDeclaration", safety.reasons.join("; "));

    const run: ProjectRun = {
      id: this.dependencies.ids.next("project-run") as ProjectRunId,
      learnerId,
      projectId,
      environmentDeclaration: JSON.stringify(safetyPlan.environment),
      targetScope: safetyPlan.targetScope,
      artifacts: [],
      verificationResults: [],
      rollbackOutcome: "not-required",
      contentVersion: project.contentVersion,
    };
    return this.dependencies.projectRepository.save(run);
  }

  async submitArtifact(runId: ProjectRunId, submission: ProjectArtifactSubmission): Promise<Result<ProjectArtifact, DomainError>> {
    if (!hasText(submission.contentOrReference)) return validation("artifact.contentOrReference", "artifact content or reference is required");
    const runResult = await this.dependencies.projectRepository.get(runId);
    if (!runResult.ok) return runResult;
    if (runResult.value.completedAt) return validation("projectRun", "completed project runs cannot accept artifacts");
    const project = await this.dependencies.findProject(runResult.value.projectId);
    if (!project) return unavailable("the project for this run is unavailable");
    if (!project.requiredArtifactTypes.includes(submission.type)) return validation("artifact.type", "artifact type is not required by this project");

    const contentOrReference = redactSensitiveText(submission.contentOrReference);
    const artifact: ProjectArtifact = {
      id: this.dependencies.ids.next("project-artifact") as ProjectArtifactId,
      type: submission.type,
      contentOrReference,
      checksum: checksum(contentOrReference),
      producer: runResult.value.learnerId,
      createdAt: this.dependencies.clock.now(),
      redactionStatus: "redacted",
    };
    const saved = await this.dependencies.projectRepository.save({ ...runResult.value, artifacts: [...runResult.value.artifacts, artifact] });
    return saved.ok ? { ok: true, value: artifact } : saved;
  }

  async verifyProject(runId: ProjectRunId, submissions: readonly ProjectVerificationSubmission[], rollbackOutcome: RollbackOutcome = "not-required"): Promise<Result<ProjectRun, DomainError>> {
    const runResult = await this.dependencies.projectRepository.get(runId);
    if (!runResult.ok) return runResult;
    const project = await this.dependencies.findProject(runResult.value.projectId);
    if (!project) return unavailable("the project for this run is unavailable");
    const artifactIds = new Set(runResult.value.artifacts.map((artifact) => artifact.id));
    const results: VerificationResult[] = [];
    for (const submission of submissions) {
      if (!project.verificationCriteria.includes(submission.criterion)) return validation("verification.criterion", "criterion is not defined by this project");
      if (!Number.isFinite(submission.confidence) || submission.confidence < 0 || submission.confidence > 1) return validation("verification.confidence", "confidence must be between 0 and 1");
      if (submission.evidenceArtifactIds.some((id) => !artifactIds.has(id))) return validation("verification.evidenceArtifactIds", "evidence must belong to this project run");
      results.push({ criterion: submission.criterion, status: submission.status, evidenceArtifactIds: submission.evidenceArtifactIds, evaluatedAt: this.dependencies.clock.now() });
    }
    const saved = await this.dependencies.projectRepository.save({ ...runResult.value, verificationResults: results, rollbackOutcome });
    return saved;
  }

  async completeProject(runId: ProjectRunId, options: Readonly<{ appealRequested?: boolean; aiEvidenceSafe?: boolean; confidence?: number; productionLikeChange?: boolean }> = {}): Promise<Result<ProjectCompletion, DomainError>> {
    const runResult = await this.dependencies.projectRepository.get(runId);
    if (!runResult.ok) return runResult;
    const run = runResult.value;
    const project = await this.dependencies.findProject(run.projectId);
    if (!project) return unavailable("the project for this run is unavailable");

    const verified = new Map(run.verificationResults.map((result) => [result.criterion, result]));
    const failedCriteria = project.verificationCriteria.filter((criterion) => verified.get(criterion)?.status !== "passed");
    if (failedCriteria.length > 0) {
      const rollbackRun = { ...run, rollbackOutcome: run.rollbackOutcome === "not-required" ? "required" as const : run.rollbackOutcome };
      const saved = await this.dependencies.projectRepository.save(rollbackRun);
      if (!saved.ok) return saved;
      return { ok: true, value: { kind: "rollback-required", run: saved.value, failedCriteria, safetyRequirements: project.safetyRequirements, rollbackRequirements: project.rollbackRequirements } };
    }

    const reasons: string[] = [];
    if (project.requiredArtifactTypes.includes("rollback-record") && !run.artifacts.some((artifact) => artifact.type === "rollback-record")) reasons.push("rollback evidence is missing");
    if (run.rollbackOutcome === "required" || run.rollbackOutcome === "failed") reasons.push("a rollback outcome requires human review");
    if (options.aiEvidenceSafe === false) reasons.push("AI evidence is unsafe or unverified");
    if (options.productionLikeChange) reasons.push("the change appears production-like and requires human review");
    if (options.confidence !== undefined && options.confidence < this.dependencies.minimumConfidence) reasons.push("verification confidence is below the required threshold");
    if (options.appealRequested) reasons.push("the learner requested an appeal");
    if (reasons.length > 0) {
      const queued = await this.queueReview(run, project, reasons, options.appealRequested);
      if (!queued.ok) return queued;
      return { ok: true, value: { kind: "human-review-required", run, reasons, safetyRequirements: project.safetyRequirements, rollbackRequirements: project.rollbackRequirements } };
    }

    const profile = await this.dependencies.learnerProfiles.get(run.learnerId, run.contentVersion);
    if (!profile.ok) return profile;
    const completedRun: ProjectRun = { ...run, completedAt: this.dependencies.clock.now() };
    const savedRun = await this.dependencies.projectRepository.save(completedRun);
    if (!savedRun.ok) return savedRun;
    const savedProfile = await this.dependencies.learnerProfiles.save(appendProjectCompletion(profile.value, completedRun));
    if (!savedProfile.ok) return savedProfile;
    return { ok: true, value: { kind: "completed", run: savedRun.value } };
  }

  private async queueReview(run: ProjectRun, project: PracticeProject, reasons: readonly string[], appealRequested: boolean | undefined): Promise<Result<HumanReviewItem, DomainError>> {
    const createdAt = this.dependencies.clock.now();
    return this.dependencies.reviewQueue.enqueue({
      id: this.dependencies.ids.next("project-review"), learnerId: run.learnerId,
      target: { kind: "project", projectRunId: run.id }, rubricVersion: run.contentVersion,
      sourceIds: project.referencedSourceIds, reason: reasons.join("; "), createdAt,
      ...(appealRequested ? { appealRequestedAt: createdAt } : {}),
    });
  }
}

const appendProjectCompletion = (profile: LearnerProfile, run: ProjectRun): LearnerProfile => ({
  ...profile,
  completedProjectRunIds: profile.completedProjectRunIds.includes(run.id)
    ? profile.completedProjectRunIds
    : [...profile.completedProjectRunIds, run.id],
});

/** Deterministic content checksum used for immutable project-artifact receipts. */
export const checksum = (content: string): string => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < content.length; index += 1) {
    hash ^= content.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
};
