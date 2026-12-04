import * as fc from "fast-check";
import {
  ids,
  ScenarioEngine,
  type AiFacilitator,
  type AiFacilitatorRequest,
  type EvaluationResult,
  type RubricCriterion,
  type ScenarioSimulation,
  type ScenarioState,
} from "../src/domain/index.js";
import { InMemoryScenarioStateRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

interface ScenarioTransitionCase {
  readonly suffix: string;
  readonly priorResponses: readonly string[];
  readonly required: readonly [boolean, boolean, boolean];
  readonly matched: readonly [boolean, boolean, boolean];
}

const transitionCase: fc.Arbitrary<ScenarioTransitionCase> = fc.record({
  suffix: fc.stringMatching(/^[a-z0-9]{1,20}$/),
  priorResponses: fc.array(fc.stringMatching(/^[a-z][a-z0-9 ]{0,20}$/), { maxLength: 4 }),
  required: fc.tuple(fc.boolean(), fc.boolean(), fc.boolean()),
  matched: fc.tuple(fc.boolean(), fc.boolean(), fc.boolean()),
});

const expectedCriterionResult = (required: boolean, matched: boolean): EvaluationResult =>
  matched ? "correct" : required ? "incomplete" : "incorrect";

const expectedResult = (required: readonly boolean[], matched: readonly boolean[]): EvaluationResult => {
  const criteria = required.map((isRequired, index) => expectedCriterionResult(isRequired, matched[index]!));
  return criteria.includes("incomplete")
    ? "incomplete"
    : criteria.every((result) => result === "correct") ? "correct" : "incorrect";
};

const createCriteria = (suffix: string, required: readonly boolean[]): readonly [RubricCriterion, RubricCriterion, RubricCriterion] => [
  { id: ids.rubricCriterion(`evidence-${suffix}-0`), name: `evidence-${suffix}-0`, description: "First evidence item.", required: required[0]!, evidenceTerms: [`evidence-${suffix}-0`] },
  { id: ids.rubricCriterion(`evidence-${suffix}-1`), name: `evidence-${suffix}-1`, description: "Second evidence item.", required: required[1]!, evidenceTerms: [`evidence-${suffix}-1`] },
  { id: ids.rubricCriterion(`evidence-${suffix}-2`), name: `evidence-${suffix}-2`, description: "Third evidence item.", required: required[2]!, evidenceTerms: [`evidence-${suffix}-2`] },
];

class CapturingFacilitator implements AiFacilitator {
  public request: AiFacilitatorRequest | undefined;

  public async facilitate(request: AiFacilitatorRequest): Promise<unknown> {
    this.request = request;
    return {
      reasoningSummary: "The rubric was evaluated against the current turn.",
      criterionFindings: request.rubric.map((criterion) => ({ criterionId: criterion.id, finding: `Checked ${criterion.name}.` })),
      citedSourceIds: request.publishedContext.sourceIds,
      uncertainty: 0,
      feedback: `AI feedback for ${request.scenarioState.learnerResponses.length} turns.`,
      nextAction: "Continue the sandbox investigation.",
      safety: "safe",
    };
  }
}

/**
 * Property 9: Valid scenario turns append state and use the rubric.
 * **Validates: Requirements 6.8, 6.9**
 */
export const validScenarioTransitionsProperty = async (): Promise<void> => {
  await fc.assert(
    fc.asyncProperty(transitionCase, async ({ suffix, priorResponses, required, matched }) => {
      const version = ids.contentVersion(`scenario-property-v-${suffix}`);
      const scenarioId = ids.scenario(`scenario-property-${suffix}`);
      const criteria = createCriteria(suffix, required);
      const scenario: ScenarioSimulation = {
        id: scenarioId,
        questionId: ids.question(`scenario-property-question-${suffix}`),
        kind: "scenario",
        initialFacts: { environment: "sandbox" },
        allowedTurns: priorResponses.length + 1,
        rubricCriteria: criteria,
        stateSchema: {},
        feedback: {
          correct: "All rubric evidence is present.",
          incorrect: "Optional evidence is absent.",
          incomplete: "Required evidence is absent.",
          nextLearningAction: "Review the scenario rubric.",
        },
        contentVersion: version,
      };
      const state: ScenarioState = {
        sessionId: ids.session(`scenario-property-session-${suffix}`),
        scenarioId,
        facts: scenario.initialFacts,
        learnerResponses: priorResponses,
        rubricEvaluations: [],
        aiResponses: priorResponses.map((_, index) => `Prior AI response ${index}.`),
        updatedAt: "2025-01-01T00:00:00.000Z",
        contentVersion: version,
      };
      const response = criteria
        .filter((_, index) => matched[index])
        .map((criterion) => criterion.evidenceTerms![0])
        .join(" ") || "No rubric evidence supplied.";
      const sourceId = ids.sourceRecord(`scenario-property-source-${suffix}`);
      const facilitator = new CapturingFacilitator();
      const states = new InMemoryScenarioStateRepository();
      const engine = new ScenarioEngine({
        states,
        facilitator,
        now: () => "2025-01-02T00:00:00.000Z",
        uncertaintyThreshold: 0.5,
      });

      const result = await engine.handleTurn(scenario, state, ids.learningUnit(`scenario-property-unit-${suffix}`), [sourceId], response);

      assert(result.ok, "a valid scenario turn is handled successfully");
      if (!result.ok) return;
      assert(result.value.kind === "evaluated", "a non-empty scenario turn creates an evaluation");
      assert(result.value.state.learnerResponses.length === priorResponses.length + 1, "the response is appended exactly once");
      assert(result.value.state.learnerResponses.slice(0, -1).every((value, index) => value === priorResponses[index]), "prior responses retain their order");
      assert(result.value.state.learnerResponses.at(-1) === response, "the submitted response is appended last");

      const expected = expectedResult(required, matched);
      assert(result.value.evaluation?.result === expected, "the scenario result follows the authored rubric criteria");
      assert(result.value.evaluation?.criteria.every((evaluation, index) => evaluation.criterionId === criteria[index]!.id && evaluation.result === expectedCriterionResult(required[index]!, matched[index]!)) === true, "each criterion evaluation follows its required evidence rule");
      assert(result.value.evaluation?.feedback === scenario.feedback[expected], "feedback matches the rubric result");

      assert(facilitator.request?.scenarioState.learnerResponses.length === priorResponses.length + 1, "the AI receives the state after the response append");
      assert(facilitator.request?.scenarioState.learnerResponses.at(-1) === response, "the AI receives the current learner response in updated state");
      assert(result.value.ai?.kind === "available", "the valid facilitator response is available");
      assert(result.value.state.aiResponses.at(-1) === `AI feedback for ${priorResponses.length + 1} turns.`, "the returned state appends AI feedback for the updated turn count");

      const persisted = await states.get(state.sessionId, scenarioId);
      assert(persisted.ok && persisted.value.learnerResponses.at(-1) === response, "the appended response persists in scenario state");
      assert(persisted.ok && persisted.value.aiResponses.at(-1) === `AI feedback for ${priorResponses.length + 1} turns.`, "the AI response persists with the updated state");
    }),
    { numRuns: 100 },
  );
};

void validScenarioTransitionsProperty();
