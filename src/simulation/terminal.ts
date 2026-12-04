import type { ScenarioPack, ScenarioVariant, ScenarioVariantId } from "./scenario-pack.js";
import { renderEvidencePanel, renderRevealedPanels } from "./panel-render.js";
import { buildSimulationReview, renderReviewMarkdown, type SimulationReview } from "./review.js";
import { buildWorkspaceModel, renderWorkspace, type WorkspaceModel } from "./workspace.js";
import {
  scoreSimulation,
  startSimulation,
  submitSimulationInput,
  type SimulationOutcome,
  type SimulationScore,
  type SimulationState,
} from "./scenario-session.js";

const planLabels: Readonly<Record<string, string>> = {
  scope: "范围",
  baseline: "基线",
  change: "单一变更",
  validation: "验证",
  stop_condition: "停止条件",
  rollback: "回滚",
};

export const renderSimulationStart = (state: SimulationState): string => [
  `[sim] 场景：${state.moduleId} / 变体 ${state.variant}`,
  `环境：${state.environment.split("/").pop()?.trim() ?? state.environment}`,
  "已知事实：",
  ...state.facts.map((fact) => `- ${fact}`),
  `可用操作：${state.availableOperations.join("、")}`,
  "输入只读命令或证据请求；输入“计划”后按行填写字段；输入 /status 查看状态。",
].join("\n");

export const renderSimulationOutcome = (outcome: SimulationOutcome): string => {
  switch (outcome.kind) {
    case "evidence":
      return [
        `[合成证据${outcome.alreadyRevealed ? " · 已揭示" : ""}] ${outcome.evidence.id}`,
        outcome.evidence.response,
        ...(outcome.panel === undefined ? [] : ["", renderEvidencePanel(outcome.panel)]),
      ].join("\n");
    case "locked": {
      const prerequisites = outcome.missingEvidence
        .map((item) => `「${item.aliases[0] ?? item.id}」（可输入：${item.aliases.slice(0, 2).join(" / ")}）`)
        .join("；");
      return `[未解锁] 需要先取得前置证据：${prerequisites}。取得后再重新输入本请求。`;
    }
    case "rejected":
      return [
        "[已拒绝：安全边界]",
        "该操作不会在仿真中执行。",
        `原因：${outcome.rule.reason}`,
        `安全下一步：${outcome.rule.suggestedNext}`,
      ].join("\n");
    case "plan-incomplete":
      return `[计划待补全] 缺少：${outcome.missing.map((field) => planLabels[field] ?? field).join("、")}。`;
    case "plan-accepted":
      return [
        "[计划完整] 仅校验字段完整性，不执行任何操作。",
        outcome.result,
      ].join("\n");
    case "unsupported":
      return [
        `[不支持] ${outcome.message}`,
        `可尝试的请求：${outcome.suggestions.join("、")}`,
      ].join("\n");
  }
};

export const renderSimulationStatus = (state: SimulationState, variant: ScenarioVariant): string => {
  const score = scoreSimulation(state, variant);
  const planLines = Object.entries(state.plan.fields)
    .map(([field, value]) => `- ${planLabels[field] ?? field}：${value}`);
  return [
    `场景：${state.moduleId} / 变体 ${state.variant} · ${state.environment}`,
    `已揭示证据：${score.evidenceCount} 条${state.revealedEvidence.length === 0 ? "" : `（${state.revealedEvidence.map((entry) => entry.id).join("、")}）`}`,
    `安全拒绝：${score.rejectedOperationCount} 次`,
    `计划字段：${score.planFieldsComplete} 个已填，${score.planFieldsRequired} 个必需；${score.planAccepted ? "已通过门槛" : "未通过"}`,
    ...(planLines.length === 0 ? ["- 尚未提交计划字段"] : planLines),
  ].join("\n");
};

/** Text-only terminal adapter over the simulation kernel. It never executes commands. */
export class SimulationSession {
  private currentState: SimulationState;
  private readonly variant: ScenarioVariant;

  public constructor(pack: ScenarioPack, variantId: ScenarioVariantId) {
    const variant = pack.variants[variantId];
    if (variant === undefined) throw new Error(`scenario pack ${pack.moduleId} has no variant ${variantId}`);
    this.variant = variant;
    this.currentState = startSimulation(pack, variantId);
  }

  public get state(): SimulationState {
    return this.currentState;
  }

  public start(): string {
    return renderSimulationStart(this.currentState);
  }

  public submit(input: string): string {
    const result = submitSimulationInput(this.currentState, this.variant, input);
    this.currentState = result.state;
    return renderSimulationOutcome(result.outcome);
  }

  public status(): string {
    return renderSimulationStatus(this.currentState, this.variant);
  }

  public panels(): string {
    return renderRevealedPanels(this.currentState, this.variant);
  }

  public workspace(): string {
    return renderWorkspace(this.currentState, this.variant);
  }

  public model(): WorkspaceModel {
    return buildWorkspaceModel(this.currentState, this.variant);
  }

  public review(): SimulationReview {
    return buildSimulationReview(this.currentState, this.variant);
  }

  public reviewMarkdown(): string {
    return renderReviewMarkdown(this.review());
  }

  public score(): SimulationScore {
    return scoreSimulation(this.currentState, this.variant);
  }
}
