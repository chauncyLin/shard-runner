import type { EvaluationEvent } from "./audit.js";
import type { Clock, DomainError, IdGenerator, Result } from "./contracts.js";
import type {
  CompetencyAssessmentId,
  ContentVersionId,
  EvaluationEventId,
  LearnerId,
  LearningUnitId,
  ProjectRunId,
  ReviewActivityId,
  ReviewDecisionId,
  SourceRecordId,
} from "./identifiers.js";
import type { ProjectArtifact } from "./project.js";
import type { EvaluationResult } from "./question.js";
import type { SourceRecord } from "./source.js";
import { redactArtifactForDisplay } from "./safety.js";

export interface ReviewActivity {
  readonly id: ReviewActivityId;
  readonly learnerId: LearnerId;
  readonly unitId: LearningUnitId;
  readonly sourceCompetencyId: CompetencyAssessmentId;
  readonly status: "scheduled" | "completed";
  readonly outcome?: "passed" | "needs-more-practice";
  readonly scheduledAt: string;
  readonly completedAt?: string;
  readonly contentVersion: ContentVersionId;
}

export interface ReviewDecision {
  readonly id: ReviewDecisionId;
  readonly reviewerId: string;
  readonly priorEvaluationId: EvaluationEventId;
  readonly rubricVersion: string;
  readonly decision: EvaluationResult;
  readonly rationale: string;
  readonly decidedAt: string;
}

export type ReviewRole = "author" | "learner" | "reviewer" | "administrator";
export interface ReviewActor { readonly id: string; readonly role: ReviewRole; }
export type ReviewTarget = Readonly<{ kind: "evaluation"; evaluationId: EvaluationEventId }> | Readonly<{ kind: "project"; projectRunId: ProjectRunId }>;

export interface HumanReviewItem {
  readonly id: string;
  readonly learnerId: LearnerId;
  readonly target: ReviewTarget;
  readonly rubricVersion: string;
  readonly sourceIds: readonly SourceRecordId[];
  readonly reason: string;
  readonly createdAt: string;
  readonly appealRequestedAt?: string;
  readonly claimedBy?: string;
  readonly claimExpiresAt?: string;
}

export interface ReviewOverride {
  readonly id: ReviewDecisionId;
  readonly reviewItemId: string;
  readonly reviewerId: string;
  readonly priorResult: EvaluationResult;
  readonly result: EvaluationResult;
  readonly rubricVersion: string;
  readonly rationale: string;
  readonly decidedAt: string;
}

export interface ReviewQueueRepository {
  enqueue(item: HumanReviewItem): Promise<Result<HumanReviewItem, DomainError>>;
  get(itemId: string): Promise<Result<HumanReviewItem, DomainError>>;
  save(item: HumanReviewItem): Promise<Result<HumanReviewItem, DomainError>>;
  appendOverride(override: ReviewOverride): Promise<Result<ReviewOverride, DomainError>>;
  listOverrides(itemId: string): Promise<readonly ReviewOverride[]>;
}

export interface ReviewDetail {
  readonly item: HumanReviewItem;
  readonly readOnly: boolean;
  readonly artifacts: readonly Readonly<ProjectArtifact & { readonly displayContent: string }>[];
  readonly rubricVersion: string;
  readonly sources: readonly SourceRecord[];
  readonly events: readonly EvaluationEvent[];
  readonly overrides: readonly ReviewOverride[];
}

export interface HumanReviewServiceDependencies {
  readonly queue: ReviewQueueRepository;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly findProjectArtifacts: (runId: ProjectRunId) => Promise<readonly ProjectArtifact[]>;
  readonly findSources: (sourceIds: readonly SourceRecordId[]) => Promise<readonly SourceRecord[]>;
  readonly findEvents: (target: ReviewTarget) => Promise<readonly EvaluationEvent[]>;
}

const forbidden = (action: string, message: string): Result<never, DomainError> => ({ ok: false, error: { kind: "forbidden", action, message } });
const conflict = (message: string): Result<never, DomainError> => ({ ok: false, error: { kind: "conflict", resource: "human-review", message } });
const validText = (value: string): boolean => value.trim().length > 0;
const hasRole = (actor: ReviewActor, ...roles: readonly ReviewRole[]): boolean => roles.includes(actor.role);
const isExpired = (item: HumanReviewItem, now: string): boolean => item.claimExpiresAt !== undefined && item.claimExpiresAt <= now;

/** Append-only human review queue with bounded reviewer claims and scoped views. */
export class HumanReviewService {
  public constructor(private readonly dependencies: HumanReviewServiceDependencies) {}

  async enqueue(actor: ReviewActor, input: Omit<HumanReviewItem, "id" | "createdAt">): Promise<Result<HumanReviewItem, DomainError>> {
    if (!hasRole(actor, "author", "administrator")) return forbidden("enqueue-review", "only authors and administrators may create review items");
    if (!validText(input.reason) || !validText(input.rubricVersion)) return { ok: false, error: { kind: "validation", field: "review", message: "a reason and rubric version are required" } };
    return this.dependencies.queue.enqueue({ ...input, id: this.dependencies.ids.next("human-review"), createdAt: this.dependencies.clock.now() });
  }

  async requestAppeal(actor: ReviewActor, itemId: string): Promise<Result<HumanReviewItem, DomainError>> {
    const item = await this.dependencies.queue.get(itemId);
    if (!item.ok) return item;
    if (actor.role === "learner" && actor.id !== item.value.learnerId) return forbidden("appeal-review", "learners may appeal only their own work");
    if (!hasRole(actor, "learner", "administrator")) return forbidden("appeal-review", "only the learner or an administrator may request an appeal");
    return this.dependencies.queue.save({ ...item.value, appealRequestedAt: this.dependencies.clock.now() });
  }

  async claim(actor: ReviewActor, itemId: string, timeoutMs: number): Promise<Result<HumanReviewItem, DomainError>> {
    if (!hasRole(actor, "reviewer", "administrator")) return forbidden("claim-review", "only reviewers and administrators may claim review work");
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return { ok: false, error: { kind: "validation", field: "timeoutMs", message: "claim timeout must be positive" } };
    const item = await this.dependencies.queue.get(itemId);
    if (!item.ok) return item;
    const now = this.dependencies.clock.now();
    if (item.value.claimedBy && item.value.claimedBy !== actor.id && !isExpired(item.value, now)) return conflict("the item is currently claimed and is read-only to other reviewers");
    return this.dependencies.queue.save({ ...item.value, claimedBy: actor.id, claimExpiresAt: new Date(new Date(now).getTime() + timeoutMs).toISOString() });
  }

  async release(actor: ReviewActor, itemId: string): Promise<Result<HumanReviewItem, DomainError>> {
    const item = await this.dependencies.queue.get(itemId);
    if (!item.ok) return item;
    if (actor.role !== "administrator" && item.value.claimedBy !== actor.id) return forbidden("release-review", "only the claiming reviewer or an administrator may release a claim");
    const { claimedBy: _claimedBy, claimExpiresAt: _claimExpiresAt, ...released } = item.value;
    return this.dependencies.queue.save(released);
  }

  async view(actor: ReviewActor, itemId: string): Promise<Result<ReviewDetail, DomainError>> {
    const item = await this.dependencies.queue.get(itemId);
    if (!item.ok) return item;
    if (actor.role === "learner" && actor.id !== item.value.learnerId) return forbidden("view-review", "learners may view only their own artifacts and progress");
    if (!hasRole(actor, "learner", "reviewer", "author", "administrator")) return forbidden("view-review", "the actor has no review access");
    const artifacts = item.value.target.kind === "project" ? await this.dependencies.findProjectArtifacts(item.value.target.projectRunId) : [];
    const [sources, events, overrides] = await Promise.all([
      this.dependencies.findSources(item.value.sourceIds), this.dependencies.findEvents(item.value.target), this.dependencies.queue.listOverrides(itemId),
    ]);
    const now = this.dependencies.clock.now();
    return { ok: true, value: {
      item: item.value,
      readOnly: actor.role === "learner" || (item.value.claimedBy !== undefined && item.value.claimedBy !== actor.id && !isExpired(item.value, now)),
      artifacts: artifacts.map((artifact) => ({ ...artifact, displayContent: redactArtifactForDisplay(artifact.contentOrReference) })),
      rubricVersion: item.value.rubricVersion, sources, events, overrides,
    } };
  }

  async override(actor: ReviewActor, itemId: string, priorResult: EvaluationResult, result: EvaluationResult, rationale: string): Promise<Result<ReviewOverride, DomainError>> {
    if (!hasRole(actor, "reviewer", "administrator")) return forbidden("override-review", "only reviewers and administrators may append overrides");
    if (!validText(rationale)) return { ok: false, error: { kind: "validation", field: "rationale", message: "an override rationale is required" } };
    const item = await this.dependencies.queue.get(itemId);
    if (!item.ok) return item;
    const now = this.dependencies.clock.now();
    if (item.value.claimedBy !== actor.id && actor.role !== "administrator" && !isExpired(item.value, now)) return forbidden("override-review", "the reviewer must hold the active claim");
    const override: ReviewOverride = { id: this.dependencies.ids.next("review-override") as ReviewDecisionId, reviewItemId: itemId, reviewerId: actor.id, priorResult, result, rubricVersion: item.value.rubricVersion, rationale, decidedAt: now };
    return this.dependencies.queue.appendOverride(override);
  }
}
