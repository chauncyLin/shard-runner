import type { ContentVersionId, LearningUnitId, QuestionId, RubricCriterionId, ScenarioId, SessionId, SourceRecordId } from "./identifiers.js";
import type { DomainError, Result } from "./contracts.js";
import type { FeedbackTemplate, EvaluationResult } from "./question.js";
import { redactSensitiveText } from "./safety.js";

export interface RubricCriterion {
  readonly id: RubricCriterionId;
  readonly name: string;
  readonly description: string;
  readonly required: boolean;
  /** Authored evidence phrases. When omitted, the named criterion is required in the response. */
  readonly evidenceTerms?: readonly [string, ...string[]];
}

export interface ScenarioSimulation {
  readonly id: ScenarioId;
  readonly questionId: QuestionId;
  readonly kind: "scenario";
  readonly initialFacts: Readonly<Record<string, string>>;
  readonly allowedTurns: number;
  readonly rubricCriteria: readonly [RubricCriterion, ...RubricCriterion[]];
  readonly stateSchema: Readonly<Record<string, "string" | "number" | "boolean">>;
  readonly feedback: FeedbackTemplate;
  readonly contentVersion: ContentVersionId;
}

export interface RubricEvaluation {
  readonly criterionId: RubricCriterionId;
  readonly result: EvaluationResult;
  readonly rationale: string;
}

export interface ScenarioState {
  readonly sessionId: SessionId;
  readonly scenarioId: ScenarioId;
  readonly facts: Readonly<Record<string, string>>;
  readonly learnerResponses: readonly string[];
  readonly rubricEvaluations: readonly RubricEvaluation[];
  readonly aiResponses: readonly string[];
  readonly updatedAt: string;
  readonly contentVersion: ContentVersionId;
}

export interface ScenarioStateRepository {
  get(sessionId: SessionId, scenarioId: ScenarioId): Promise<Result<ScenarioState, DomainError>>;
  save(state: ScenarioState): Promise<Result<ScenarioState, DomainError>>;
}

export interface AiFacilitatorRequest {
  readonly publishedContext: Readonly<{
    learningUnitId: LearningUnitId;
    contentVersion: ContentVersionId;
    sourceIds: readonly SourceRecordId[];
    facts: Readonly<Record<string, string>>;
  }>;
  readonly scenarioState: ScenarioState;
  readonly rubric: readonly RubricCriterion[];
  readonly redactedLearnerResponse: string;
}

export interface AiCriterionFinding {
  readonly criterionId: RubricCriterionId;
  readonly finding: string;
}

/** The adapter has no tool, command, or execution capability in its contract. */
export interface AiFacilitator {
  facilitate(request: AiFacilitatorRequest): Promise<unknown>;
}

export interface ValidAiFacilitatorResponse {
  readonly reasoningSummary: string;
  readonly criterionFindings: readonly AiCriterionFinding[];
  readonly citedSourceIds: readonly SourceRecordId[];
  readonly uncertainty: number;
  readonly feedback: string;
  readonly nextAction: string;
  readonly safety: "safe";
}

export type AiFacilitatorOutcome =
  | Readonly<{ kind: "available"; response: ValidAiFacilitatorResponse }>
  | Readonly<{ kind: "unavailable"; reason: string }>
  | Readonly<{ kind: "review-required"; reason: string }>;

export interface ScenarioTurnResult {
  readonly kind: "evaluated" | "invalid-submission";
  readonly state: ScenarioState;
  readonly evaluation: Readonly<{ result: EvaluationResult; criteria: readonly RubricEvaluation[]; feedback: string }> | undefined;
  readonly ai: AiFacilitatorOutcome | undefined;
  readonly requiredFields: readonly string[] | undefined;
}

export interface ScenarioTurnDependencies {
  readonly states: ScenarioStateRepository;
  readonly facilitator: AiFacilitator;
  readonly now: () => string;
  readonly uncertaintyThreshold: number;
}

const ok = <Value>(value: Value): Result<Value, DomainError> => ({ ok: true, value });
const invalid = (field: string, message: string): Result<never, DomainError> => ({ ok: false, error: { kind: "validation", field, message } });

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value);
const nonEmptyString = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

export const evaluateScenarioRubric = (
  criteria: readonly RubricCriterion[],
  response: string,
): Readonly<{ result: EvaluationResult; criteria: readonly RubricEvaluation[] }> => {
  const normalizedResponse = response.toLocaleLowerCase();
  const evaluations = criteria.map((criterion) => {
    const evidenceTerms = criterion.evidenceTerms ?? [criterion.name];
    const matched = evidenceTerms.every((term) => normalizedResponse.includes(term.toLocaleLowerCase()));
    const result: EvaluationResult = matched ? "correct" : criterion.required ? "incomplete" : "incorrect";
    return {
      criterionId: criterion.id,
      result,
      rationale: matched
        ? `Response supplies evidence for ${criterion.name}.`
        : `Response does not supply the required evidence for ${criterion.name}.`,
    };
  });
  const result: EvaluationResult = evaluations.some((evaluation) => evaluation.result === "incomplete")
    ? "incomplete"
    : evaluations.every((evaluation) => evaluation.result === "correct") ? "correct" : "incorrect";
  return { result, criteria: evaluations };
};

export const validateAiFacilitatorResponse = (
  value: unknown,
  request: AiFacilitatorRequest,
  uncertaintyThreshold: number,
): AiFacilitatorOutcome => {
  if (!isRecord(value)) return { kind: "unavailable", reason: "AI facilitator returned a malformed response." };
  if (value.safety === "unsafe") return { kind: "review-required", reason: "AI facilitator marked the response unsafe." };
  if (value.safety !== "safe") return { kind: "unavailable", reason: "AI facilitator response did not declare safe handling." };
  if (!nonEmptyString(value.reasoningSummary) || !nonEmptyString(value.feedback) || !nonEmptyString(value.nextAction)) {
    return { kind: "unavailable", reason: "AI facilitator response is missing required text fields." };
  }
  if (typeof value.uncertainty !== "number" || !Number.isFinite(value.uncertainty) || value.uncertainty < 0 || value.uncertainty > 1) {
    return { kind: "unavailable", reason: "AI facilitator response has invalid uncertainty." };
  }
  if (value.uncertainty > uncertaintyThreshold) return { kind: "review-required", reason: "AI facilitator uncertainty exceeds the review threshold." };
  if (!Array.isArray(value.citedSourceIds) || value.citedSourceIds.some((id) => typeof id !== "string" || !request.publishedContext.sourceIds.includes(id as SourceRecordId))) {
    return { kind: "unavailable", reason: "AI facilitator cited a source outside the published context." };
  }
  if (!Array.isArray(value.criterionFindings) || value.criterionFindings.some((finding) => !isRecord(finding) || typeof finding.criterionId !== "string" || !nonEmptyString(finding.finding) || !request.rubric.some((criterion) => criterion.id === finding.criterionId))) {
    return { kind: "unavailable", reason: "AI facilitator returned invalid rubric findings." };
  }
  return {
    kind: "available",
    response: {
      reasoningSummary: value.reasoningSummary,
      criterionFindings: value.criterionFindings.map((finding) => ({ criterionId: finding.criterionId as RubricCriterionId, finding: finding.finding as string })),
      citedSourceIds: value.citedSourceIds as SourceRecordId[],
      uncertainty: value.uncertainty,
      feedback: value.feedback,
      nextAction: value.nextAction,
      safety: "safe",
    },
  };
};

/** Persists valid scenario turns before AI facilitation; AI output can never replace the authored rubric result. */
export class ScenarioEngine {
  public constructor(private readonly dependencies: ScenarioTurnDependencies) {}

  public async handleTurn(
    scenario: ScenarioSimulation,
    state: ScenarioState,
    learningUnitId: LearningUnitId,
    sourceIds: readonly SourceRecordId[],
    response: string,
  ): Promise<Result<ScenarioTurnResult, DomainError>> {
    if (state.scenarioId !== scenario.id || state.contentVersion !== scenario.contentVersion) {
      return invalid("scenarioState", "must match the scenario and content version");
    }
    if (response.trim().length === 0) {
      return ok({ kind: "invalid-submission", state, evaluation: undefined, ai: undefined, requiredFields: ["response"] });
    }
    if (state.learnerResponses.length >= scenario.allowedTurns) {
      return invalid("response", "scenario has reached its allowed turn limit");
    }

    const rubric = evaluateScenarioRubric(scenario.rubricCriteria, response);
    const updatedState: ScenarioState = {
      ...state,
      learnerResponses: [...state.learnerResponses, response],
      rubricEvaluations: [...state.rubricEvaluations, ...rubric.criteria],
      updatedAt: this.dependencies.now(),
    };
    const saved = await this.dependencies.states.save(updatedState);
    if (!saved.ok) return saved;

    const request: AiFacilitatorRequest = {
      publishedContext: { learningUnitId, contentVersion: scenario.contentVersion, sourceIds, facts: state.facts },
      scenarioState: saved.value,
      rubric: scenario.rubricCriteria,
      redactedLearnerResponse: redactSensitiveText(response),
    };
    const ai = validateAiFacilitatorResponse(await this.dependencies.facilitator.facilitate(request), request, this.dependencies.uncertaintyThreshold);
    const finalState = ai.kind === "available"
      ? { ...saved.value, aiResponses: [...saved.value.aiResponses, ai.response.feedback], updatedAt: this.dependencies.now() }
      : saved.value;
    if (ai.kind === "available") {
      const finalSave = await this.dependencies.states.save(finalState);
      if (!finalSave.ok) return finalSave;
    }
    return ok({
      kind: "evaluated",
      state: finalState,
      evaluation: { result: rubric.result, criteria: rubric.criteria, feedback: scenario.feedback[rubric.result] },
      ai,
      requiredFields: undefined,
    });
  }
}
