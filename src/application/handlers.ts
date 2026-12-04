import type { EvaluationEvent } from "../domain/audit.js";
import { KnowledgeCatalog } from "../domain/catalog.js";
import type { Clock, DomainError, IdGenerator, Result } from "../domain/contracts.js";
import { KnowledgeBasePublisher, type KnowledgeBaseDraft } from "../domain/governance.js";
import type {
  ContentVersionId, IdempotencyKey, LearnerId, LearningUnitId, PracticeProjectId,
  ProjectRunId, QuestionId, SessionId,
} from "../domain/identifiers.js";
import { evaluateQuestion, type QuestionEvaluation } from "../domain/question-evaluation.js";
import type { LearnerSubmission, Question } from "../domain/question.js";
import { EvaluationRecordingService, LearnerProgressService, type EvaluationRecorder } from "../domain/progress.js";
import { PracticeProjectService, type ProjectArtifact, type ProjectArtifactSubmission, type ProjectCompletion, type ProjectVerificationSubmission, type RollbackOutcome } from "../domain/project.js";
import type { LearnerProfileRepository } from "../domain/repositories.js";
import type { HumanReviewService, ReviewActor, ReviewOverride } from "../domain/review.js";
import { ScenarioEngine, type ScenarioSimulation, type ScenarioState } from "../domain/scenario.js";
import { SessionOrchestrator, type SessionStartResult } from "../domain/session.js";
import type { SafetyPlan } from "../domain/safety.js";

/** Stable presentation contract shared by HTTP and UI adapters. */
export type ApplicationResponse<T> =
  | Readonly<{ kind: "success"; value: T }>
  | Readonly<{ kind: "validation"; field: string; message: string }>
  | Readonly<{ kind: "unavailable"; message: string }>
  | Readonly<{ kind: "forbidden"; action: string; message: string }>
  | Readonly<{ kind: "conflict"; resource: string; message: string }>
  | Readonly<{ kind: "unscorable"; reason: string }>
  | Readonly<{ kind: "rollback-required"; value: Extract<ProjectCompletion, { kind: "rollback-required" }> }>
  | Readonly<{ kind: "review-required"; reasons: readonly string[]; value?: unknown }>;

const respond = <T>(result: Result<T, DomainError>): ApplicationResponse<T> => {
  if (result.ok) return { kind: "success", value: result.value };
  switch (result.error.kind) {
    case "validation": return { kind: "validation", field: result.error.field, message: result.error.message };
    case "forbidden": return { kind: "forbidden", action: result.error.action, message: result.error.message };
    case "conflict": return { kind: "conflict", resource: result.error.resource, message: result.error.message };
    case "not-found": return { kind: "unavailable", message: `${result.error.resource} is unavailable.` };
    case "unavailable": return { kind: "unavailable", message: result.error.message };
  }
};

export interface ApplicationHandlerDependencies {
  readonly publisher: KnowledgeBasePublisher;
  readonly catalog: KnowledgeCatalog;
  readonly sessions: SessionOrchestrator;
  readonly progress: LearnerProgressService;
  readonly projects: PracticeProjectService;
  readonly reviews: HumanReviewService;
  readonly learnerProfiles: LearnerProfileRepository;
  readonly evaluationRecorder: EvaluationRecorder;
  readonly scenarioEngine: ScenarioEngine;
  /** Resolves only questions from the requested published snapshot. */
  readonly findQuestion: (contentVersion: ContentVersionId, questionId: QuestionId) => Promise<Question | undefined>;
  readonly findScenario: (scenarioId: string) => Promise<ScenarioSimulation | undefined>;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export type SessionSubmission = Readonly<{
  learnerId: LearnerId;
  contentVersion: ContentVersionId;
  sessionId: SessionId;
  questionId: QuestionId;
  submission: LearnerSubmission;
  idempotencyKey: IdempotencyKey;
  scenarioState?: ScenarioState;
}>;

/** Composes domain services without exposing their error conventions to transport or UI code. */
export class LearningApplicationHandlers {
  public constructor(private readonly dependencies: ApplicationHandlerDependencies) {}

  async publish(draft: KnowledgeBaseDraft): Promise<ApplicationResponse<Awaited<ReturnType<KnowledgeBasePublisher["publish"]>> extends Result<infer Value, DomainError> ? Value : never>> {
    return respond(await this.dependencies.publisher.publish(draft));
  }

  async browseDomain(contentVersion: ContentVersionId, domainId: Parameters<KnowledgeCatalog["getDomain"]>[1]): Promise<ApplicationResponse<Awaited<ReturnType<KnowledgeCatalog["getDomain"]>> extends Result<infer Value, DomainError> ? Value : never>> {
    return respond(await this.dependencies.catalog.getDomain(contentVersion, domainId));
  }

  async browseLearningUnit(contentVersion: ContentVersionId, unitId: LearningUnitId): Promise<ApplicationResponse<Awaited<ReturnType<KnowledgeCatalog["getLearningUnit"]>> extends Result<infer Value, DomainError> ? Value : never>> {
    return respond(await this.dependencies.catalog.getLearningUnit(contentVersion, unitId));
  }

  async startSession(learnerId: LearnerId, contentVersion: ContentVersionId, selectedUnitId?: LearningUnitId): Promise<ApplicationResponse<SessionStartResult>> {
    return respond(await this.dependencies.sessions.startSession(learnerId, contentVersion, selectedUnitId));
  }

  async submitSession(input: SessionSubmission): Promise<ApplicationResponse<QuestionEvaluation | Readonly<{ kind: "scenario"; value: unknown }>>> {
    const question = await this.dependencies.findQuestion(input.contentVersion, input.questionId);
    if (!question) return { kind: "unavailable", message: "question is unavailable in the published content version." };
    const unit = await this.dependencies.catalog.getLearningUnit(input.contentVersion, question.unitId);
    if (!unit.ok) return respond(unit);
    if (!unit.value.questions.some((candidate) => candidate.id === question.id)) return { kind: "unavailable", message: "question is unavailable in the published content version." };

    if (input.submission.kind === "scenario") return this.submitScenario(input, question);
    const evaluated = evaluateQuestion(question, input.submission);
    if (!evaluated.ok) return respond(evaluated);
    if (evaluated.value.kind === "invalid-submission") return { kind: "success", value: evaluated.value };
    const recorded = await this.recordEvaluation(input, question, evaluated.value.result, evaluated.value.feedback);
    if (recorded.kind !== "success") return recorded;
    return { kind: "success", value: evaluated.value };
  }

  async getProgress(learnerId: LearnerId, contentVersion: ContentVersionId): Promise<ApplicationResponse<Awaited<ReturnType<LearnerProgressService["getProgress"]>> extends Result<infer Value, DomainError> ? Value : never>> {
    return respond(await this.dependencies.progress.getProgress(learnerId, contentVersion));
  }

  async startProject(learnerId: LearnerId, projectId: PracticeProjectId, safetyPlan: SafetyPlan): Promise<ApplicationResponse<Awaited<ReturnType<PracticeProjectService["startProject"]>> extends Result<infer Value, DomainError> ? Value : never>> {
    return respond(await this.dependencies.projects.startProject(learnerId, projectId, safetyPlan));
  }

  async submitProjectArtifact(runId: ProjectRunId, submission: ProjectArtifactSubmission): Promise<ApplicationResponse<ProjectArtifact>> {
    return respond(await this.dependencies.projects.submitArtifact(runId, submission));
  }

  async verifyProject(runId: ProjectRunId, submissions: readonly ProjectVerificationSubmission[], rollbackOutcome?: RollbackOutcome): Promise<ApplicationResponse<Awaited<ReturnType<PracticeProjectService["verifyProject"]>> extends Result<infer Value, DomainError> ? Value : never>> {
    return respond(await this.dependencies.projects.verifyProject(runId, submissions, rollbackOutcome));
  }

  async completeProject(runId: ProjectRunId, options?: Parameters<PracticeProjectService["completeProject"]>[1]): Promise<ApplicationResponse<ProjectCompletion>> {
    const result = await this.dependencies.projects.completeProject(runId, options);
    if (!result.ok) return respond(result);
    if (result.value.kind === "rollback-required") return { kind: "rollback-required", value: result.value };
    if (result.value.kind === "human-review-required") return { kind: "review-required", reasons: result.value.reasons, value: result.value };
    return { kind: "success", value: result.value };
  }

  async decideReview(actor: ReviewActor, itemId: string, priorResult: Parameters<HumanReviewService["override"]>[2], result: Parameters<HumanReviewService["override"]>[3], rationale: string): Promise<ApplicationResponse<ReviewOverride>> {
    return respond(await this.dependencies.reviews.override(actor, itemId, priorResult, result, rationale));
  }

  private async submitScenario(input: SessionSubmission, question: Question): Promise<ApplicationResponse<QuestionEvaluation | Readonly<{ kind: "scenario"; value: unknown }>>> {
    if (input.submission.kind !== "scenario") return { kind: "unavailable", message: "scenario submission is unavailable." };
    if (!input.scenarioState) return { kind: "validation", field: "scenarioState", message: "scenario submissions require the current scenario state." };
    const scenario = await this.dependencies.findScenario(input.scenarioState.scenarioId);
    if (!scenario || scenario.questionId !== question.id || scenario.contentVersion !== input.contentVersion) return { kind: "unavailable", message: "scenario is unavailable in the published content version." };
    const unitView = await this.dependencies.catalog.getLearningUnit(input.contentVersion, question.unitId);
    if (!unitView.ok) return respond(unitView);
    const turn = await this.dependencies.scenarioEngine.handleTurn(
      scenario,
      input.scenarioState,
      question.unitId,
      unitView.value.sources.map((source) => source.id),
      input.submission.response,
    );
    if (!turn.ok) return respond(turn);
    if (turn.value.kind === "invalid-submission") return { kind: "success", value: { kind: "invalid-submission", requiredFields: turn.value.requiredFields ?? [], guidance: "Provide the required answer fields." } };
    const recorded = await this.recordEvaluation(input, question, turn.value.evaluation?.result ?? "incomplete", turn.value.evaluation?.feedback ?? "Scenario evaluation unavailable.");
    if (recorded.kind !== "success") return recorded;
    if (turn.value.ai?.kind === "review-required") return { kind: "review-required", reasons: [turn.value.ai.reason], value: turn.value };
    if (turn.value.ai?.kind === "unavailable") return { kind: "unavailable", message: turn.value.ai.reason };
    return { kind: "success", value: { kind: "scenario", value: turn.value } };
  }

  private async recordEvaluation(input: SessionSubmission, question: Question, result: EvaluationEvent["result"], feedback: string): Promise<ApplicationResponse<EvaluationEvent>> {
    const profile = await this.dependencies.learnerProfiles.get(input.learnerId, input.contentVersion);
    if (!profile.ok) return respond(profile);
    const event: EvaluationEvent = {
      id: this.dependencies.ids.next("evaluation-event") as EvaluationEvent["id"], learnerId: input.learnerId,
      response: input.submission.kind === "scenario" ? input.submission.response : JSON.stringify(input.submission), responseRedacted: input.submission.kind === "scenario",
      questionId: question.id, unitId: question.unitId, validity: "valid", result, evaluator: { type: "rule", version: "1" }, feedback,
      completedAt: this.dependencies.clock.now(), contentVersion: input.contentVersion,
    };
    const recorded = await new EvaluationRecordingService({ store: this.dependencies.evaluationRecorder }).record(event, profile.value, input.idempotencyKey);
    if (!recorded.ok) return respond(recorded);
    const saved = await this.dependencies.learnerProfiles.save(recorded.value.profile);
    return saved.ok ? { kind: "success", value: recorded.value.event } : respond(saved);
  }
}
