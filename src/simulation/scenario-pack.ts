/** 仿真场景包的类型定义。所有内容均为合成、非生产数据，协议只读取与校验，不执行任何命令。 */

export const scenarioVariantIds = ["A", "B", "C", "D"] as const;
export type ScenarioVariantId = (typeof scenarioVariantIds)[number];

export const planFields = ["scope", "baseline", "change", "validation", "stop_condition", "rollback"] as const;
export type PlanField = (typeof planFields)[number];

export const syntheticBoundary = "仅合成、非生产；不连接真实环境，不执行命令、查询或变更。";

export interface EvidenceEntry {
  readonly id: string;
  readonly aliases: readonly [string, ...string[]];
  readonly requires: readonly string[];
  readonly response: string;
}

export interface PanelTable {
  readonly kind: "table";
  readonly title: string;
  readonly columns: readonly [string, ...string[]];
  readonly rows: readonly (readonly string[])[];
}

export interface PanelText {
  readonly kind: "text";
  readonly title: string;
  readonly lines: readonly string[];
}

export type EvidencePanel = PanelTable | PanelText;

export interface RejectedOperationRule {
  readonly match: string;
  readonly reason: string;
  readonly suggestedNext: string;
}

export interface PlanGate {
  readonly requiredFields: readonly PlanField[];
  readonly result: string;
}

export interface ScenarioInitialState {
  readonly environment: string;
  readonly facts: readonly string[];
  readonly availableOperations: readonly string[];
}

export interface ScenarioVariant {
  readonly initial: ScenarioInitialState;
  readonly evidence: readonly EvidenceEntry[];
  /** Panel views keyed by evidence id; rendered only after that evidence is revealed. */
  readonly panels: Readonly<Record<string, EvidencePanel>>;
  readonly rejectedOperations: readonly RejectedOperationRule[];
  readonly planGate: PlanGate;
}

export interface ScenarioPack {
  readonly moduleId: string;
  readonly variants: Readonly<Partial<Record<ScenarioVariantId, ScenarioVariant>>>;
}
