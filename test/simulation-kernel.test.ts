import { loadScenarioPack } from "../src/simulation/pack-loader.js";
import { startSimulation, submitSimulationInput } from "../src/simulation/scenario-session.js";
import { SimulationSession } from "../src/simulation/terminal.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const fixture = `
module_id: LIN-TEST
variants:
  A:
    initial:
      environment: synthetic-non-production / test-lab-a
      facts: ["合成事实：任务耗时从 20 分钟增加到 65 分钟。"]
      available_operations: [top, vmstat, iostat]
    evidence:
      - id: scope
        aliases: ["确认范围", "ps"]
        requires: []
        response: "合成范围：test-lab-a、10:00-10:30。"
      - id: cpu
        aliases: ["vmstat 1 5", "top"]
        requires: [scope]
        response: "合成 CPU：us=92-96%，wa=1-2%。"
      - id: io
        aliases: ["iostat -x 1 3"]
        requires: [scope]
        response: "合成设备：vdb util 99%，await 420ms。"
    panels:
      cpu:
        kind: table
        title: 合成 CPU 面板
        columns: [指标, 值]
        rows:
          - [用户 CPU, "94%"]
          - [iowait, "1%"]
    rejected_operations:
      - match: "restart|rm -rf"
        reason: "未经范围限定的变更会破坏基线。"
        suggested_next: "先请求同一窗口的设备证据。"
    plan_gate:
      required_fields: [scope, baseline, validation, stop_condition, rollback]
      result: "合成计划结果：可登记一次测试并行度实验，不执行变更。"
`;

export const simulationKernelExamples = (): void => {
  const pack = loadScenarioPack(fixture);
  assert(pack.moduleId === "LIN-TEST", "module id should be loaded");
  const variantA = pack.variants.A;
  if (variantA === undefined) throw new Error("fixture variant A should be loaded");

  let state = startSimulation(pack, "A");
  assert(state.facts.length === 1, "initial facts should be present");
  assert(state.revealedEvidence.length === 0, "no evidence should start revealed");

  const locked = submitSimulationInput(state, variantA, "vmstat 1 5");
  assert(locked.outcome.kind === "locked", "dependent evidence must stay locked");
  assert(locked.outcome.kind === "locked" && locked.outcome.missingEvidenceIds[0] === "scope", "locked evidence should name the missing prerequisite");
  state = locked.state;

  const scope = submitSimulationInput(state, variantA, "确认范围");
  assert(scope.outcome.kind === "evidence" && scope.outcome.evidence.id === "scope", "scope evidence should be revealed");
  state = scope.state;

  const cpu = submitSimulationInput(state, variantA, "vmstat 1 5");
  assert(cpu.outcome.kind === "evidence" && cpu.outcome.evidence.id === "cpu", "cpu evidence should be revealed after scope");
  assert(cpu.outcome.kind === "evidence" && cpu.outcome.panel?.kind === "table", "revealed evidence should carry its panel");
  state = cpu.state;

  const repeated = submitSimulationInput(state, variantA, "查看范围");
  assert(repeated.outcome.kind === "unsupported", "unknown alias should not match unrelated evidence");

  const rejected = submitSimulationInput(state, variantA, "systemctl restart etl-demo");
  assert(rejected.outcome.kind === "rejected", "restart must be rejected");
  assert(rejected.state.rejections.length === 1, "rejection should be recorded");
  state = rejected.state;

  const headerOnly = submitSimulationInput(state, variantA, "计划");
  assert(headerOnly.outcome.kind === "plan-incomplete", "plan header alone should request fields");
  assert(
    headerOnly.outcome.kind === "plan-incomplete" && headerOnly.outcome.missing.length === 5,
    "plan header alone should list every required field",
  );
  state = headerOnly.state;

  const partialPlan = submitSimulationInput(state, variantA, "计划\nscope: test-lab-a 的 etl-demo");
  assert(partialPlan.outcome.kind === "plan-incomplete", "partial plan should be incomplete");
  assert(
    partialPlan.outcome.kind === "plan-incomplete" && partialPlan.outcome.missing.length === 4,
    "partial plan should report four missing fields",
  );
  state = partialPlan.state;

  const fullPlan = submitSimulationInput(state, variantA, [
    "计划",
    "scope: test-lab-a 的 etl-demo",
    "baseline: 10:00-10:30 P95 65 分钟",
    "validation: 单作业 P95 小于 30 分钟且 CPU 低于 85%",
    "stop_condition: 错误率上升或 CPU 超过 90%",
    "rollback: 恢复原并行度并确认生效",
  ].join("\n"));
  assert(fullPlan.outcome.kind === "plan-accepted", "complete plan should pass the gate");
  state = fullPlan.state;
  assert(state.planAccepted, "state should record the accepted plan");

  const session = new SimulationSession(pack, "A");
  assert(session.start().includes("LIN-TEST"), "terminal start should render the scenario");
  assert(session.submit("iostat -x 1 3").includes("未解锁"), "terminal should render locked evidence");
  assert(session.submit("确认范围").includes("合成范围"), "terminal should reveal scope evidence");
  assert(session.submit("vmstat 1 5").includes("合成 CPU 面板"), "terminal should render a panel after reveal");
  assert(session.panels().includes("合成 CPU 面板"), "panel view should list revealed panels only");
  assert(session.workspace().includes("=== 面板 ==="), "workspace should group panels into one view");
  assert(session.workspace().includes("合成 CPU 面板"), "workspace should include revealed panels");
  assert(session.status().includes("已揭示证据"), "terminal status should render evidence counts");
  assert(session.score().planAccepted === false, "score should reflect the current plan state");
};
