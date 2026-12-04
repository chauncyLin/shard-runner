import {
  planFields,
  type PlanField,
  type ScenarioVariant,
} from "./scenario-pack.js";
import {
  scoreSimulation,
  type SimulationOutcome,
  type SimulationScore,
  type SimulationState,
} from "./scenario-session.js";

export interface ReviewTurn {
  readonly input: string;
  readonly outcome: SimulationOutcome["kind"];
}

export interface ReviewEvidence {
  readonly id: string;
  readonly response: string;
}

export interface ReviewPanel {
  readonly evidenceId: string;
  readonly title: string;
  readonly kind: "table" | "text";
}

export interface ReviewRejection {
  readonly input: string;
  readonly reason: string;
  readonly suggestedNext: string;
}

export interface SimulationReview {
  readonly moduleId: string;
  readonly variant: string;
  readonly host: string;
  readonly facts: readonly string[];
  readonly turns: readonly ReviewTurn[];
  readonly revealed: readonly ReviewEvidence[];
  readonly panels: readonly ReviewPanel[];
  readonly rejections: readonly ReviewRejection[];
  readonly plan: Readonly<{
    fields: Readonly<Partial<Record<PlanField, string>>>;
    missing: readonly PlanField[];
    accepted: boolean;
  }>;
  readonly score: SimulationScore;
  readonly recommendations: readonly string[];
}

const planLabels: Readonly<Record<string, string>> = {
  scope: "范围",
  baseline: "基线",
  change: "单一变更",
  validation: "验证",
  stop_condition: "停止条件",
  rollback: "回滚",
};

const buildRecommendations = (state: SimulationState, variant: ScenarioVariant, score: SimulationScore): readonly string[] => {
  const recommendations: string[] = [];
  if (score.rejectedOperationCount > 0) {
    recommendations.push(`出现 ${score.rejectedOperationCount} 次安全拒绝：先完成取证，再提交变更计划。`);
  }
  if (score.evidenceCount < variant.evidence.length) {
    recommendations.push(`仍有 ${variant.evidence.length - score.evidenceCount} 条证据未揭示：回到取证输入补齐证据链。`);
  }
  if (!score.planAccepted) {
    const missing = variant.planGate.requiredFields
      .filter((field) => (state.plan.fields[field] ?? "").trim().length === 0)
      .map((field) => planLabels[field] ?? field);
    if (missing.length > 0) recommendations.push(`计划缺少：${missing.join("、")}。`);
  }
  if (score.planAccepted && score.rejectedOperationCount === 0 && score.evidenceCount === variant.evidence.length) {
    recommendations.push("本轮取证与计划均完成：可进入同一场景的下一变体，或选择关联场景巩固。");
  }
  recommendations.push("复盘只使用已揭示证据与过程记录，不包含未解锁证据或标准答案。");
  return recommendations;
};

/** Builds a learner-safe review payload: revealed evidence only, no locked evidence or answer keys. */
export const buildSimulationReview = (state: SimulationState, variant: ScenarioVariant): SimulationReview => {
  const score = scoreSimulation(state, variant);
  return {
    moduleId: state.moduleId,
    variant: state.variant,
    host: state.environment.split("/").pop()?.trim() ?? state.environment,
    facts: state.facts,
    turns: state.turns.map((turn) => ({ input: turn.input, outcome: turn.outcome })),
    revealed: state.revealedEvidence.map((evidence) => ({ id: evidence.id, response: evidence.response })),
    panels: state.revealedEvidence.flatMap((evidence) => {
      const panel = variant.panels[evidence.id];
      return panel === undefined ? [] : [{ evidenceId: evidence.id, title: panel.title, kind: panel.kind }];
    }),
    rejections: state.rejections.map((record) => ({
      input: record.input,
      reason: record.rule.reason,
      suggestedNext: record.rule.suggestedNext,
    })),
    plan: { fields: state.plan.fields, missing: state.plan.missing, accepted: state.plan.accepted },
    score,
    recommendations: buildRecommendations(state, variant, score),
  };
};

/** Plain-text summary intended to be pasted into a learner-facing AI assistant. */
export const renderReviewMarkdown = (review: SimulationReview): string => {
  const planLines = planFields
    .filter((field) => (review.plan.fields[field] ?? "").trim().length > 0)
    .map((field) => `- ${planLabels[field] ?? field}：${review.plan.fields[field]}`);
  return [
    `# 仿真复盘 · ${review.moduleId} / 变体 ${review.variant}`,
    "",
    `环境：${review.host}`,
    `过程评分：证据 ${review.score.evidenceCount} 条、安全拒绝 ${review.score.rejectedOperationCount} 次、计划字段 ${review.score.planFieldsComplete}/${review.score.planFieldsRequired}、计划${review.plan.accepted ? "已通过" : "未通过"}`,
    "",
    "## 已知事实",
    ...review.facts.map((fact) => `- ${fact}`),
    "",
    "## 输入记录",
    ...review.turns.map((turn, index) => `${index + 1}. [${turn.outcome}] ${turn.input}`),
    "",
    "## 已揭示证据",
    ...review.revealed.flatMap((evidence) => [`- ${evidence.id}：${evidence.response}`]),
    ...(review.panels.length === 0 ? [] : ["", `面板：${review.panels.map((panel) => panel.title).join("、")}`]),
    "",
    "## 安全拒绝",
    ...(review.rejections.length === 0
      ? ["- 无"]
      : review.rejections.flatMap((record) => [
        `- 输入：${record.input}`,
        `  原因：${record.reason}`,
        `  建议：${record.suggestedNext}`,
      ])),
    "",
    "## 变更计划",
    ...(planLines.length === 0 ? ["- 尚未提交计划字段"] : planLines),
    ...(review.plan.missing.length === 0
      ? []
      : [`- 缺少：${review.plan.missing.map((field) => planLabels[field] ?? field).join("、")}`]),
    "",
    "## 指导建议",
    ...review.recommendations.map((recommendation) => `- ${recommendation}`),
    "",
  ].join("\n");
};
