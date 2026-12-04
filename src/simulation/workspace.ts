import { renderRevealedPanels } from "./panel-render.js";
import type { PlanField, ScenarioVariant } from "./scenario-pack.js";
import { scoreSimulation, type SimulationScore, type SimulationState } from "./scenario-session.js";

const planLabels: Readonly<Record<PlanField, string>> = {
  scope: "范围",
  baseline: "基线",
  change: "单一变更",
  validation: "验证",
  stop_condition: "停止条件",
  rollback: "回滚",
};

export interface WorkspacePanelModel {
  readonly evidenceId: string;
  readonly title: string;
  readonly kind: "table" | "text";
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
  readonly lines: readonly string[];
}

export interface EnvironmentProfile {
  readonly domain: string;
  readonly tool: string;
  readonly host: string;
  readonly prompt: string;
  readonly tabs: readonly string[];
  readonly headline: string;
}

interface DomainDescriptor {
  readonly domain: string;
  readonly tool: string;
  readonly promptStyle: "shell" | "console";
}

const domainDescriptors: Readonly<Record<string, DomainDescriptor>> = {
  LIN: { domain: "Linux", tool: "主机诊断终端", promptStyle: "shell" },
  STO: { domain: "存储", tool: "HDFS 存储控制台", promptStyle: "shell" },
  CMP: { domain: "计算", tool: "计算引擎控制台", promptStyle: "console" },
  COM: { domain: "组件", tool: "组件运行控制台", promptStyle: "console" },
  STB: { domain: "稳定性", tool: "可观测性工作台", promptStyle: "console" },
  AIC: { domain: "AI 工程", tool: "AI 工程审查台", promptStyle: "console" },
  XD: { domain: "跨域", tool: "跨域联合视图", promptStyle: "console" },
};

/** Scenario-derived shell: labels, prompt and tabs come from the pack, not a fixed page. */
export const buildEnvironmentProfile = (state: SimulationState, variant: ScenarioVariant): EnvironmentProfile => {
  const descriptor = domainDescriptors[state.moduleId.slice(0, 3)]
    ?? { domain: "通用", tool: "仿真工作台", promptStyle: "console" as const };
  const host = state.environment.split("/").pop()?.trim() || "synthetic-lab";
  return {
    domain: descriptor.domain,
    tool: descriptor.tool,
    host,
    prompt: descriptor.promptStyle === "shell" ? `${host}:~$` : `${state.moduleId.toLowerCase()}@${host}>`,
    tabs: variant.initial.availableOperations,
    headline: state.facts[0] ?? "合成非生产环境",
  };
};

export interface WorkspaceModel {
  readonly moduleId: string;
  readonly variant: string;
  readonly environment: string;
  readonly boundary: string;
  readonly facts: readonly string[];
  readonly availableOperations: readonly string[];
  readonly revealed: readonly Readonly<{ id: string; response: string }>[];
  readonly unrevealedCount: number;
  readonly panels: readonly WorkspacePanelModel[];
  readonly plan: Readonly<{
    fields: Readonly<Partial<Record<PlanField, string>>>;
    missing: readonly PlanField[];
    accepted: boolean;
  }>;
  readonly rejections: readonly Readonly<{ input: string; reason: string; suggestedNext: string }>[];
  readonly score: SimulationScore;
  readonly profile: EnvironmentProfile;
}

/** JSON-safe view for non-terminal clients; never includes answers for locked evidence. */
export const buildWorkspaceModel = (state: SimulationState, variant: ScenarioVariant): WorkspaceModel => {
  const revealedIds = new Set(state.revealedEvidence.map((evidence) => evidence.id));
  return {
    moduleId: state.moduleId,
    variant: state.variant,
    environment: state.environment,
    boundary: state.boundary,
    facts: state.facts,
    availableOperations: state.availableOperations,
    revealed: state.revealedEvidence.map((evidence) => ({ id: evidence.id, response: evidence.response })),
    unrevealedCount: variant.evidence.filter((evidence) => !revealedIds.has(evidence.id)).length,
    panels: state.revealedEvidence.flatMap((evidence) => {
      const panel = variant.panels[evidence.id];
      if (panel === undefined) return [];
      return [panel.kind === "table"
        ? {
          evidenceId: evidence.id,
          title: panel.title,
          kind: "table" as const,
          columns: panel.columns,
          rows: panel.rows,
          lines: [] as readonly string[],
        }
        : {
          evidenceId: evidence.id,
          title: panel.title,
          kind: "text" as const,
          columns: [] as readonly string[],
          rows: [] as readonly (readonly string[])[],
          lines: panel.lines,
        }];
    }),
    plan: {
      fields: state.plan.fields,
      missing: variant.planGate.requiredFields
        .filter((field) => (state.plan.fields[field] ?? "").trim().length === 0),
      accepted: state.planAccepted,
    },
    rejections: state.rejections.map((record) => ({
      input: record.input,
      reason: record.rule.reason,
      suggestedNext: record.rule.suggestedNext,
    })),
    score: scoreSimulation(state, variant),
    profile: buildEnvironmentProfile(state, variant),
  };
};

/** Client-neutral workspace view: scenario, evidence timeline, panels, plan and safety in one block. */
export const renderWorkspace = (state: SimulationState, variant: ScenarioVariant): string => {
  const score = scoreSimulation(state, variant);
  const revealedIds = new Set(state.revealedEvidence.map((evidence) => evidence.id));
  const unrevealed = variant.evidence.filter((evidence) => !revealedIds.has(evidence.id)).length;
  const planLines = Object.entries(state.plan.fields)
    .map(([field, value]) => `- ${planLabels[field as PlanField] ?? field}：${value}`);
  const missingFields = variant.planGate.requiredFields
    .filter((field) => (state.plan.fields[field] ?? "").trim().length === 0);
  const missingLine = missingFields.length === 0
    ? "计划字段：已齐备"
    : `计划字段：缺少 ${missingFields.map((field) => planLabels[field]).join("、")}`;
  const rejectionLines = state.rejections.length === 0
    ? ["安全拒绝：0 次"]
    : [
      `安全拒绝：${state.rejections.length} 次`,
      ...state.rejections.map((record) => `- ${record.input} → ${record.rule.reason}`),
    ];

  return [
    "=== 场景 ===",
    `${state.moduleId} / 变体 ${state.variant} · ${state.environment}`,
    state.boundary,
    ...state.facts.map((fact) => `- ${fact}`),
    "",
    "=== 证据 ===",
    `已揭示 ${score.evidenceCount} 条：${state.revealedEvidence.map((evidence) => evidence.id).join("、") || "无"}`,
    `未揭示 ${unrevealed} 条`,
    "",
    "=== 面板 ===",
    renderRevealedPanels(state, variant),
    "",
    "=== 计划 ===",
    missingLine,
    ...(planLines.length === 0 ? ["- 尚未填写"] : planLines),
    ...(state.planAccepted ? ["状态：已通过计划门槛（仅校验，不执行）"] : []),
    "",
    "=== 安全 ===",
    ...rejectionLines,
    "",
    "=== 可用操作 ===",
    state.availableOperations.join("、"),
    "提示：直接输入证据请求；输入“计划”后逐行填写字段；/status、/panel、/workspace 可随时查看状态。",
  ].join("\n");
};
