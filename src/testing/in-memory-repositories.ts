import type { EvaluationEvent } from "../domain/audit.js";
import type { DomainError, Result } from "../domain/contracts.js";
import type { ContentVersionId, EvaluationEventId, IdempotencyKey, LearnerId, PracticeProjectId, ProjectRunId } from "../domain/identifiers.js";
import type { CompetencyAssessment, LearnerProfile } from "../domain/learner.js";
import type { KnowledgeBaseSnapshot } from "../domain/content.js";
import type { ProjectRun } from "../domain/project.js";
import type { HumanReviewItem, ReviewActivity, ReviewDecision, ReviewOverride, ReviewQueueRepository } from "../domain/review.js";
import type { ScenarioState, ScenarioStateRepository } from "../domain/scenario.js";
import type { CompetencyAssessmentRepository, EvaluationLedger, KnowledgeBaseRepository, LearnerProfileRepository, ProjectRunRepository, ReviewActivityRepository, ReviewDecisionLedger } from "../domain/repositories.js";
import { validateIdempotencyKey, validateNonEmptyIdentifier } from "../domain/validation.js";

type AppendOutcome<T> = Readonly<{ value: T; replayed: boolean }>;

const clone = <T>(value: T): T => structuredClone(value);
const ok = <T>(value: T): Result<T, DomainError> => ({ ok: true, value: clone(value) });
const notFound = (resource: string, id: string): Result<never, DomainError> => ({ ok: false, error: { kind: "not-found", resource, id } });
const conflict = (resource: string, message: string): Result<never, DomainError> => ({ ok: false, error: { kind: "conflict", resource, message } });

export class InMemoryKnowledgeBaseRepository implements KnowledgeBaseRepository {
  private readonly snapshots = new Map<ContentVersionId, KnowledgeBaseSnapshot>();

  async getPublished(version: ContentVersionId): Promise<Result<KnowledgeBaseSnapshot, DomainError>> {
    const snapshot = this.snapshots.get(version);
    return snapshot ? ok(snapshot) : notFound("knowledge-base", version);
  }

  async savePublished(snapshot: KnowledgeBaseSnapshot): Promise<Result<KnowledgeBaseSnapshot, DomainError>> {
    if (snapshot.status !== "published") return conflict("knowledge-base", "only published snapshots may be saved");
    const existing = this.snapshots.get(snapshot.contentVersion);
    if (existing) return JSON.stringify(existing) === JSON.stringify(snapshot) ? ok(existing) : conflict("knowledge-base", "content version is immutable");
    this.snapshots.set(snapshot.contentVersion, clone(snapshot));
    return ok(snapshot);
  }
}

export class InMemoryLearnerProfileRepository implements LearnerProfileRepository {
  private readonly profiles = new Map<string, LearnerProfile>();
  private key(learnerId: LearnerId, version: ContentVersionId): string { return `${learnerId}\u0000${version}`; }

  async get(learnerId: LearnerId, version: ContentVersionId): Promise<Result<LearnerProfile, DomainError>> {
    const profile = this.profiles.get(this.key(learnerId, version));
    return profile ? ok(profile) : notFound("learner-profile", `${learnerId}:${version}`);
  }

  async save(profile: LearnerProfile): Promise<Result<LearnerProfile, DomainError>> {
    this.profiles.set(this.key(profile.learnerId, profile.activeContentVersion), clone(profile));
    return ok(profile);
  }
}

export class InMemoryEvaluationLedger implements EvaluationLedger {
  private readonly events = new Map<EvaluationEventId, EvaluationEvent>();
  private readonly outcomes = new Map<IdempotencyKey, EvaluationEvent>();

  async append(event: EvaluationEvent, idempotencyKey?: IdempotencyKey): Promise<Result<EvaluationEvent, DomainError>> {
    return this.appendWithOutcome(event, idempotencyKey ?? (event.id as unknown as IdempotencyKey)).then((result) =>
      result.ok ? ok(result.value.value) : result,
    );
  }

  async appendWithOutcome(event: EvaluationEvent, idempotencyKey: IdempotencyKey): Promise<Result<AppendOutcome<EvaluationEvent>, DomainError>> {
    const keyValidation = validateIdempotencyKey(idempotencyKey);
    if (!keyValidation.ok) return keyValidation;
    const eventIdValidation = validateNonEmptyIdentifier(event.id, "evaluationEvent.id");
    if (!eventIdValidation.ok) return eventIdValidation;
    const previous = this.outcomes.get(idempotencyKey);
    if (previous) return ok({ value: previous, replayed: true });
    if (this.events.has(event.id)) return conflict("evaluation-event", "event identifier already exists");
    const stored = clone(event);
    this.events.set(stored.id, stored);
    this.outcomes.set(idempotencyKey, stored);
    return ok({ value: stored, replayed: false });
  }

  async get(eventId: EvaluationEventId): Promise<Result<EvaluationEvent, DomainError>> {
    const event = this.events.get(eventId);
    return event ? ok(event) : notFound("evaluation-event", eventId);
  }

  count(): number { return this.events.size; }
}

export class InMemoryCompetencyAssessmentRepository implements CompetencyAssessmentRepository {
  private readonly assessments: CompetencyAssessment[];

  public constructor(assessments: readonly CompetencyAssessment[] = []) {
    this.assessments = assessments.map(clone);
  }

  async listForLearner(learnerId: LearnerId, version: ContentVersionId): Promise<readonly CompetencyAssessment[]> {
    return this.assessments
      .filter((assessment) => assessment.learnerId === learnerId && assessment.contentVersion === version)
      .map(clone);
  }

  async save(assessment: CompetencyAssessment): Promise<Result<CompetencyAssessment, DomainError>> {
    const existing = this.assessments.find((candidate) => candidate.id === assessment.id);
    if (existing) return JSON.stringify(existing) === JSON.stringify(assessment) ? ok(existing) : conflict("competency-assessment", "assessment identifier is immutable");
    this.assessments.push(clone(assessment));
    return ok(assessment);
  }
}

export class InMemoryProjectRunRepository implements ProjectRunRepository {
  private readonly runs = new Map<ProjectRunId, ProjectRun>();

  async get(runId: ProjectRunId): Promise<Result<ProjectRun, DomainError>> {
    const run = this.runs.get(runId);
    return run ? ok(run) : notFound("project-run", runId);
  }

  async save(run: ProjectRun): Promise<Result<ProjectRun, DomainError>> {
    this.runs.set(run.id, clone(run));
    return ok(run);
  }

  async findByProject(projectId: PracticeProjectId): Promise<readonly ProjectRun[]> {
    return [...this.runs.values()].filter((run) => run.projectId === projectId).map(clone);
  }
}

export class InMemoryReviewActivityRepository implements ReviewActivityRepository {
  private readonly activities: ReviewActivity[];

  public constructor(activities: readonly ReviewActivity[] = []) {
    this.activities = activities.map(clone);
  }

  async get(activityId: ReviewActivity["id"]): Promise<Result<ReviewActivity, DomainError>> {
    const activity = this.activities.find((candidate) => candidate.id === activityId);
    return activity ? ok(activity) : notFound("review-activity", activityId);
  }

  async listScheduled(learnerId: LearnerId, version: ContentVersionId): Promise<readonly ReviewActivity[]> {
    return this.activities
      .filter((activity) => activity.learnerId === learnerId && activity.contentVersion === version && activity.status === "scheduled")
      .map(clone);
  }

  async save(activity: ReviewActivity): Promise<Result<ReviewActivity, DomainError>> {
    const index = this.activities.findIndex((candidate) => candidate.id === activity.id);
    if (index < 0) {
      this.activities.push(clone(activity));
      return ok(activity);
    }
    const existing = this.activities[index]!;
    if (existing.status === "completed" && JSON.stringify(existing) !== JSON.stringify(activity)) {
      return conflict("review-activity", "completed review activities are immutable");
    }
    if (existing.status === "scheduled" && activity.status === "scheduled" && JSON.stringify(existing) !== JSON.stringify(activity)) {
      return conflict("review-activity", "scheduled review activities may only transition to completed");
    }
    this.activities[index] = clone(activity);
    return ok(activity);
  }
}
export class InMemoryScenarioStateRepository implements ScenarioStateRepository {
  private readonly states = new Map<string, ScenarioState>();

  private key(sessionId: ScenarioState["sessionId"], scenarioId: ScenarioState["scenarioId"]): string {
    return `${sessionId}\u0000${scenarioId}`;
  }

  async get(sessionId: ScenarioState["sessionId"], scenarioId: ScenarioState["scenarioId"]): Promise<Result<ScenarioState, DomainError>> {
    const state = this.states.get(this.key(sessionId, scenarioId));
    return state ? ok(state) : notFound("scenario-state", `${sessionId}:${scenarioId}`);
  }

  async save(state: ScenarioState): Promise<Result<ScenarioState, DomainError>> {
    const key = this.key(state.sessionId, state.scenarioId);
    const existing = this.states.get(key);
    if (existing && state.learnerResponses.length < existing.learnerResponses.length) {
      return conflict("scenario-state", "valid learner responses are append-only");
    }
    this.states.set(key, clone(state));
    return ok(state);
  }
}

export class InMemoryReviewDecisionLedger implements ReviewDecisionLedger {
  private readonly decisions = new Map<string, ReviewDecision>();

  async append(decision: ReviewDecision): Promise<Result<ReviewDecision, DomainError>> {
    if (this.decisions.has(decision.id)) return conflict("review-decision", "decision identifier already exists");
    this.decisions.set(decision.id, clone(decision));
    return ok(decision);
  }
}

export class InMemoryLearnerEvaluationStore {
  private readonly profiles = new InMemoryLearnerProfileRepository();
  private readonly ledger = new InMemoryEvaluationLedger();

  async append(event: EvaluationEvent, profile: LearnerProfile, key: IdempotencyKey): Promise<Result<AppendOutcome<{ event: EvaluationEvent; profile: LearnerProfile }>, DomainError>> {
    const profileId = validateNonEmptyIdentifier(profile.learnerId, "learnerProfile.learnerId");
    if (!profileId.ok) return profileId;
    if (event.validity !== "valid") {
      return { ok: false, error: { kind: "validation", field: "evaluation.validity", message: "only valid evaluations can be recorded" } };
    }
    if (event.learnerId !== profile.learnerId || event.contentVersion !== profile.activeContentVersion) {
      return { ok: false, error: { kind: "validation", field: "learnerProfile", message: "must match the event learner and content version" } };
    }
    const projectedProfile: LearnerProfile = {
      ...profile,
      evaluationIds: profile.evaluationIds.includes(event.id) ? profile.evaluationIds : [...profile.evaluationIds, event.id],
    };
    const appended = await this.ledger.appendWithOutcome(event, key);
    if (!appended.ok) return appended;
    if (appended.value.replayed) {
      const stored = await this.profiles.get(profile.learnerId, profile.activeContentVersion);
      if (!stored.ok) return { ok: false, error: { kind: "unavailable", message: "idempotency outcome has no profile projection" } };
      return ok({ value: { event: appended.value.value, profile: stored.value }, replayed: true });
    }
    const saved = await this.profiles.save(projectedProfile);
    if (!saved.ok) throw new Error("In-memory profile save failed after validation");
    return ok({ value: { event: appended.value.value, profile: saved.value }, replayed: false });
  }

  async getProfile(learnerId: LearnerId, version: ContentVersionId): Promise<Result<LearnerProfile, DomainError>> {
    return this.profiles.get(learnerId, version);
  }

  eventCount(): number { return this.ledger.count(); }
}


export class InMemoryReviewQueueRepository implements ReviewQueueRepository {
  private readonly items = new Map<string, HumanReviewItem>();
  private readonly overrides = new Map<string, ReviewOverride[]>();

  async enqueue(item: HumanReviewItem): Promise<Result<HumanReviewItem, DomainError>> {
    if (this.items.has(item.id)) return conflict("human-review", "review item identifier already exists");
    this.items.set(item.id, clone(item));
    return ok(item);
  }

  async get(itemId: string): Promise<Result<HumanReviewItem, DomainError>> {
    const item = this.items.get(itemId);
    return item ? ok(item) : notFound("human-review", itemId);
  }

  async save(item: HumanReviewItem): Promise<Result<HumanReviewItem, DomainError>> {
    if (!this.items.has(item.id)) return notFound("human-review", item.id);
    this.items.set(item.id, clone(item));
    return ok(item);
  }

  async appendOverride(override: ReviewOverride): Promise<Result<ReviewOverride, DomainError>> {
    const current = this.overrides.get(override.reviewItemId) ?? [];
    if (current.some((item) => item.id === override.id)) return conflict("human-review-override", "override identifier already exists");
    this.overrides.set(override.reviewItemId, [...current, clone(override)]);
    return ok(override);
  }

  async listOverrides(itemId: string): Promise<readonly ReviewOverride[]> {
    return (this.overrides.get(itemId) ?? []).map(clone);
  }
}
