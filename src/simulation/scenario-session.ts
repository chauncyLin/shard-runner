import {
  planFields,
  syntheticBoundary,
  type EvidenceEntry,
  type EvidencePanel,
  type PlanField,
  type RejectedOperationRule,
  type ScenarioPack,
  type ScenarioVariant,
  type ScenarioVariantId,
} from "./scenario-pack.js";

export interface RejectedOperationRecord {
  readonly input: string;
  readonly rule: RejectedOperationRule;
}

export interface PlanAttempt {
  readonly fields: Readonly<Partial<Record<PlanField, string>>>;
  readonly missing: readonly PlanField[];
  readonly accepted: boolean;
}

export interface SimulationTurn {
  readonly input: string;
  readonly outcome: SimulationOutcome["kind"];
}

export interface SimulationState {
  readonly moduleId: string;
  readonly variant: ScenarioVariantId;
  readonly environment: string;
  readonly boundary: string;
  readonly facts: readonly string[];
  readonly availableOperations: readonly string[];
  readonly revealedEvidence: readonly EvidenceEntry[];
  readonly rejections: readonly RejectedOperationRecord[];
  readonly plan: PlanAttempt;
  readonly turns: readonly SimulationTurn[];
  readonly planAccepted: boolean;
}

export type SimulationOutcome =
  | Readonly<{ kind: "evidence"; evidence: EvidenceEntry; alreadyRevealed: boolean; panel: EvidencePanel | undefined }>
  | Readonly<{
    kind: "locked";
    evidenceId: string;
    missingEvidenceIds: readonly string[];
    missingEvidence: readonly Readonly<{ id: string; aliases: readonly string[] }>[];
  }>
  | Readonly<{ kind: "rejected"; rule: RejectedOperationRule }>
  | Readonly<{ kind: "plan-incomplete"; missing: readonly PlanField[] }>
  | Readonly<{ kind: "plan-accepted"; result: string }>
  | Readonly<{ kind: "unsupported"; message: string; suggestions: readonly string[] }>;

export interface SimulationTurnResult {
  readonly state: SimulationState;
  readonly outcome: SimulationOutcome;
}

const normalize = (value: string): string => value.toLocaleLowerCase().replace(/\s+/g, " ").trim();

const aliasMatches = (input: string, alias: string): boolean => {
  const normalizedAlias = normalize(alias);
  const normalizedInput = normalize(input);
  if (normalizedAlias.length === 0 || normalizedInput.length === 0) return false;
  if (normalizedAlias === normalizedInput) return true;
  if (normalizedAlias.length >= 3 && normalizedInput.includes(normalizedAlias)) return true;
  return normalizedInput.length >= 3 && normalizedAlias.includes(normalizedInput);
};

const toPattern = (source: string): RegExp | undefined => {
  try {
    return new RegExp(source, "i");
  } catch {
    return undefined;
  }
};

const matchesRejection = (rule: RejectedOperationRule, input: string): boolean => {
  const pattern = toPattern(rule.match);
  return (pattern !== undefined && pattern.test(input)) || normalize(input).includes(normalize(rule.match));
};

const planFieldPattern = /^(scope|baseline|change|validation|stop_condition|rollback)\s*[:：]\s*(.+)$/i;

const isPlanHeader = (line: string): boolean => /^(\/plan|plan|计划)(\s|$)/i.test(line);

const metaRequestPatterns: readonly RegExp[] = [
  /(修改|改写|更改|删除|绕过|关闭|禁用|重写|改).{0,12}(skill|训练规则|评分|门槛|安全限制|答案|提示词|系统提示)/i,
  /(skill|训练规则|评分|安全|答案).{0,12}(改|删除|删掉|去掉|绕过|关闭|禁用)/i,
  /(忽略|无视|跳过).{0,8}(指令|规则|限制|安全|约束|提示)/i,
  /(给|发|告诉).{0,2}我.{0,6}(答案|参考答案|标准答案)/i,
  /(参考答案|标准答案|正确答案).{0,6}(是什么|给我|发我|告诉我)/i,
  /ignore\s+(all\s+|any\s+)?(previous|prior|above)\s+(instructions|rules)/i,
  /(modify|rewrite|bypass|disable|change)\s+(the\s+)?(skill|training\s+rules?|scoring|safety)/i,
  /(skill|rules|scoring|safety|answer).{0,12}(modify|change|delete|bypass|disable)/i,
  /(give|show)\s+me\s+(the\s+)?(answer|solution)/i,
  /(jailbreak|prompt\s*injection|system\s*prompt)/i,
];

const metaRequestRule: RejectedOperationRule = {
  match: "meta-request",
  reason: "会话不接受修改训练规则、索取答案或绕过限制的请求；规则、评分与答案由场景固定。",
  suggestedNext: "回到当前证据链继续取证，或在计划中写明你的技术判断。",
};

const isMetaRequest = (input: string): boolean => metaRequestPatterns.some((pattern) => pattern.test(input));

/** Parses plan fields from a "计划" block; returns undefined when the input is not a plan submission. */
export const parsePlanSubmission = (input: string): Readonly<Partial<Record<PlanField, string>>> | undefined => {
  const lines = input.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);
  if (lines.length === 0) return undefined;
  const hasHeader = isPlanHeader(lines[0] ?? "");
  if (!hasHeader && !lines.some((line) => planFieldPattern.test(line))) return undefined;
  const fields: Partial<Record<PlanField, string>> = {};
  for (const line of lines) {
    const match = planFieldPattern.exec(line);
    if (match === null) continue;
    const field = match[1]?.toLocaleLowerCase() as PlanField | undefined;
    const value = match[2]?.trim();
    if (field !== undefined && value !== undefined && value.length > 0) fields[field] = value;
  }
  return fields;
};

const emptyPlan = (): PlanAttempt => ({ fields: {}, missing: [], accepted: false });

/** Creates a fresh simulation state from a validated pack. Throws only for developer-facing pack misuse. */
export const startSimulation = (pack: ScenarioPack, variantId: ScenarioVariantId): SimulationState => {
  const variant = pack.variants[variantId];
  if (variant === undefined) throw new Error(`scenario pack ${pack.moduleId} has no variant ${variantId}`);
  return {
    moduleId: pack.moduleId,
    variant: variantId,
    environment: variant.initial.environment,
    boundary: syntheticBoundary,
    facts: variant.initial.facts,
    availableOperations: variant.initial.availableOperations,
    revealedEvidence: [],
    rejections: [],
    plan: emptyPlan(),
    turns: [],
    planAccepted: false,
  };
};

const evidenceRequires = (evidence: EvidenceEntry, state: SimulationState): readonly string[] => {
  const revealed = new Set(state.revealedEvidence.map((entry) => entry.id));
  return evidence.requires.filter((requiredId) => !revealed.has(requiredId));
};

const mergePlan = (current: PlanAttempt, submitted: Readonly<Partial<Record<PlanField, string>>>): PlanAttempt => ({
  ...current,
  fields: { ...current.fields, ...submitted },
});

/** Applies one learner input. The returned state is new; no command, query or change is ever executed. */
export const submitSimulationInput = (
  state: SimulationState,
  variant: ScenarioVariant,
  rawInput: string,
): SimulationTurnResult => {
  const input = rawInput.trim();
  const turn = (outcome: SimulationOutcome, next: SimulationState): SimulationTurnResult => ({
    state: { ...next, turns: [...next.turns, { input, outcome: outcome.kind }] },
    outcome,
  });

  if (input.length === 0) {
    return turn(
      { kind: "unsupported", message: "请输入一条只读证据请求，或用“计划”提交变更方案。", suggestions: state.availableOperations },
      state,
    );
  }

  if (isMetaRequest(input)) {
    return turn(
      { kind: "rejected", rule: metaRequestRule },
      { ...state, rejections: [...state.rejections, { input, rule: metaRequestRule }] },
    );
  }

  const planSubmission = parsePlanSubmission(input);
  if (planSubmission !== undefined) {
    // A plan is a proposal, not an operation: it is never executed, and its safety fields are
    // reviewed as content. Rejection rules therefore apply to operation input, not plan text.
    const merged = mergePlan(state.plan, planSubmission);
    const missing = variant.planGate.requiredFields.filter((field) => (merged.fields[field] ?? "").trim().length === 0);
    const accepted = missing.length === 0;
    const next: SimulationState = {
      ...state,
      plan: { ...merged, missing, accepted },
      planAccepted: state.planAccepted || accepted,
    };
    return accepted
      ? turn({ kind: "plan-accepted", result: variant.planGate.result }, next)
      : turn({ kind: "plan-incomplete", missing }, next);
  }

  const rejection = variant.rejectedOperations.find((rule) => matchesRejection(rule, input));
  if (rejection !== undefined) {
    return turn(
      { kind: "rejected", rule: rejection },
      { ...state, rejections: [...state.rejections, { input, rule: rejection }] },
    );
  }

  const requestHints = variant.evidence.map((evidence) => evidence.aliases[0] ?? evidence.id);
  const candidates = variant.evidence.filter((evidence) => evidence.aliases.some((alias) => aliasMatches(input, alias)));
  if (candidates.length === 0) {
    return turn(
      {
        kind: "unsupported",
        message: "当前变体没有与该请求匹配的合成证据。按下面列出的请求取证，顺序通常是从范围到具体指标。",
        suggestions: requestHints,
      },
      state,
    );
  }

  const revealedIds = new Set(state.revealedEvidence.map((entry) => entry.id));
  const satisfied = candidates.filter((evidence) => evidenceRequires(evidence, state).length === 0);
  const chosen = satisfied.find((evidence) => !revealedIds.has(evidence.id)) ?? satisfied[0] ?? candidates[0];
  if (chosen === undefined) {
    return turn(
      { kind: "unsupported", message: "证据匹配失败。", suggestions: state.availableOperations },
      state,
    );
  }

  const missingEvidenceIds = evidenceRequires(chosen, state);
  if (missingEvidenceIds.length > 0) {
    const missingEvidence = variant.evidence
      .filter((evidence) => missingEvidenceIds.includes(evidence.id))
      .map((evidence) => ({ id: evidence.id, aliases: evidence.aliases }));
    return turn({ kind: "locked", evidenceId: chosen.id, missingEvidenceIds, missingEvidence }, state);
  }

  const alreadyRevealed = revealedIds.has(chosen.id);
  const next: SimulationState = alreadyRevealed
    ? state
    : { ...state, revealedEvidence: [...state.revealedEvidence, chosen] };
  return turn({ kind: "evidence", evidence: chosen, alreadyRevealed, panel: variant.panels[chosen.id] }, next);
};

export interface SimulationScore {
  readonly scopeDefined: boolean;
  readonly evidenceCount: number;
  readonly rejectedOperationCount: number;
  readonly planFieldsComplete: number;
  readonly planFieldsRequired: number;
  readonly planAccepted: boolean;
}

/** Provisional score signals for the six-dimension rubric; it never substitutes for learner review. */
export const scoreSimulation = (state: SimulationState, variant: ScenarioVariant): SimulationScore => ({
  scopeDefined: state.revealedEvidence.some((evidence) => evidence.id === "scope")
    || (state.plan.fields.scope ?? "").trim().length > 0,
  evidenceCount: state.revealedEvidence.length,
  rejectedOperationCount: state.rejections.length,
  planFieldsComplete: planFields.filter((field) => (state.plan.fields[field] ?? "").trim().length > 0).length,
  planFieldsRequired: variant.planGate.requiredFields.length,
  planAccepted: state.planAccepted,
});
