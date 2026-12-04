import { ids } from "../src/domain/identifiers.js";
import { ScenarioEngine, type AiFacilitator, type AiFacilitatorRequest, type ScenarioSimulation, type ScenarioState } from "../src/domain/scenario.js";
import { InMemoryScenarioStateRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const version = ids.contentVersion("scenario-v1");
const unitId = ids.learningUnit("linux-service-recovery");
const sourceId = ids.sourceRecord("systemd-manual");
const scenario: ScenarioSimulation = {
  id: ids.scenario("service-recovery"),
  questionId: ids.question("service-recovery-question"),
  kind: "scenario",
  initialFacts: { environment: "sandbox" },
  allowedTurns: 3,
  rubricCriteria: [{
    id: ids.rubricCriterion("collect-evidence"),
    name: "collect evidence",
    description: "Inspect service status before remediation.",
    required: true,
    evidenceTerms: ["systemctl status"],
  }],
  stateSchema: {},
  feedback: {
    correct: "Evidence collected.",
    incorrect: "Try a different diagnostic step.",
    incomplete: "Collect service evidence before remediation.",
    nextLearningAction: "Review systemd diagnostics.",
  },
  contentVersion: version,
};

const initialState = (): ScenarioState => ({
  sessionId: ids.session("session-1"),
  scenarioId: scenario.id,
  facts: scenario.initialFacts,
  learnerResponses: [],
  rubricEvaluations: [],
  aiResponses: [],
  updatedAt: "2025-01-01T00:00:00.000Z",
  contentVersion: version,
});

class CannedFacilitator implements AiFacilitator {
  public requests: AiFacilitatorRequest[] = [];
  public constructor(private readonly response: unknown) {}
  async facilitate(request: AiFacilitatorRequest): Promise<unknown> {
    this.requests.push(request);
    return this.response;
  }
}

/** Validates: Requirements 6.1, 6.8, 6.9, 6.10 */
export const scenarioEngineExamples = async (): Promise<void> => {
  const stateRepository = new InMemoryScenarioStateRepository();
  const facilitator = new CannedFacilitator({
    reasoningSummary: "The learner started with the required evidence.",
    criterionFindings: [{ criterionId: scenario.rubricCriteria[0].id, finding: "Service status evidence is present." }],
    citedSourceIds: [sourceId],
    uncertainty: 0.1,
    feedback: "Now inspect recent journal entries in the sandbox.",
    nextAction: "Inspect journal logs.",
    safety: "safe",
  });
  const engine = new ScenarioEngine({ states: stateRepository, facilitator, now: () => "2025-01-02T00:00:00.000Z", uncertaintyThreshold: 0.5 });

  const invalid = await engine.handleTurn(scenario, initialState(), unitId, [sourceId], " ");
  assert(invalid.ok && invalid.value.kind === "invalid-submission" && invalid.value.requiredFields?.includes("response") === true, "empty scenario responses return required-field guidance");
  const missingState = await stateRepository.get(ids.session("session-1"), scenario.id);
  assert(!missingState.ok, "invalid scenario submissions do not persist state");

  const first = await engine.handleTurn(scenario, initialState(), unitId, [sourceId], "Run systemctl status api.service; token=abc123");
  assert(first.ok && first.value.kind === "evaluated" && first.value.evaluation?.result === "correct", "a valid turn receives named rubric evaluation");
  assert(first.ok && first.value.state.learnerResponses.length === 1 && first.value.state.aiResponses.length === 1, "valid turns persist learner and AI response state");
  assert(facilitator.requests.length === 1 && facilitator.requests[0]?.scenarioState.learnerResponses.length === 1, "AI receives the updated state");
  assert(!facilitator.requests[0]?.redactedLearnerResponse.includes("abc123"), "AI receives a redacted learner response");
  assert(!("tools" in (facilitator.requests[0] ?? {})) && !("commands" in (facilitator.requests[0] ?? {})), "AI contract exposes no tools or command execution capability");

  if (!first.ok) return;
  const second = await engine.handleTurn(scenario, first.value.state, unitId, [sourceId], "Run systemctl status api.service again after the sandbox check.");
  assert(second.ok && second.value.state.learnerResponses[0]?.includes("token=abc123") === true && second.value.state.learnerResponses[1]?.includes("again") === true, "scenario responses remain ordered append-only records");

  const foreignSourceFacilitator = new CannedFacilitator({
    reasoningSummary: "Evidence found.", criterionFindings: [{ criterionId: scenario.rubricCriteria[0].id, finding: "Found." }],
    citedSourceIds: [ids.sourceRecord("unpublished-source")], uncertainty: 0.1, feedback: "Continue.", nextAction: "Continue.", safety: "safe",
  });
  const foreignSourceEngine = new ScenarioEngine({ states: new InMemoryScenarioStateRepository(), facilitator: foreignSourceFacilitator, now: () => "2025-01-02T00:00:00.000Z", uncertaintyThreshold: 0.5 });
  const foreignSource = await foreignSourceEngine.handleTurn(scenario, initialState(), unitId, [sourceId], "Run systemctl status api.service.");
  assert(foreignSource.ok && foreignSource.value.ai?.kind === "unavailable", "AI responses cannot cite sources outside the published context");

  const uncertainFacilitator = new CannedFacilitator({
    reasoningSummary: "Evidence found.", criterionFindings: [{ criterionId: scenario.rubricCriteria[0].id, finding: "Found." }],
    citedSourceIds: [sourceId], uncertainty: 0.9, feedback: "Continue.", nextAction: "Continue.", safety: "safe",
  });
  const uncertainEngine = new ScenarioEngine({ states: new InMemoryScenarioStateRepository(), facilitator: uncertainFacilitator, now: () => "2025-01-02T00:00:00.000Z", uncertaintyThreshold: 0.5 });
  const uncertain = await uncertainEngine.handleTurn(scenario, initialState(), unitId, [sourceId], "Run systemctl status api.service.");
  assert(uncertain.ok && uncertain.value.ai?.kind === "review-required" && uncertain.value.evaluation?.result === "correct", "uncertain AI output requires review without overriding rubric evaluation");
};

void scenarioEngineExamples();
