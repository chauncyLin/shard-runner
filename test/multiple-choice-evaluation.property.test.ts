import * as fc from "fast-check";
import { evaluateQuestion, ids, type MultipleChoiceQuestion } from "../src/domain/index.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const optionId = fc.stringMatching(/^[a-z][a-z0-9-]{0,15}$/);
const optionIds = fc.uniqueArray(optionId, { minLength: 1, maxLength: 6 });

interface MultipleChoiceCase {
  readonly optionIds: readonly string[];
  readonly correctOptionIds: readonly [string, ...string[]];
  readonly selectedOptionIds: readonly [string, ...string[]];
  readonly selectionMode: "exact-set" | "contains-all";
}

const multipleChoiceCase: fc.Arbitrary<MultipleChoiceCase> = optionIds.chain((availableOptionIds) =>
  fc
    .tuple(
      fc.subarray(availableOptionIds, { minLength: 1 }),
      fc.subarray(availableOptionIds, { minLength: 1 }),
      fc.constantFrom("exact-set" as const, "contains-all" as const),
    )
    .map(([correctOptionIds, selectedOptionIds, selectionMode]) => ({
      optionIds: availableOptionIds,
      correctOptionIds: correctOptionIds as [string, ...string[]],
      selectedOptionIds: selectedOptionIds as [string, ...string[]],
      selectionMode,
    })),
);

/**
 * Property 7: Multiple-choice evaluation exactly follows the authored option rule.
 * **Validates: Requirements 6.6**
 */
export const multipleChoiceEvaluationProperty = (): void => {
  fc.assert(
    fc.property(multipleChoiceCase, ({ optionIds: availableOptionIds, correctOptionIds, selectedOptionIds, selectionMode }) => {
      const question: MultipleChoiceQuestion = {
        id: ids.question("multiple-choice-property"),
        unitId: ids.learningUnit("multiple-choice-property-unit"),
        kind: "multiple-choice",
        prompt: "Select the correct options.",
        options: availableOptionIds.map((id) => ({ id, text: `Option ${id}` })),
        answerRule: { kind: "multiple-choice", correctOptionIds, selectionMode },
        feedback: {
          correct: "Correct selection.",
          incorrect: "Incorrect selection.",
          incomplete: "Selection is incomplete.",
          nextLearningAction: "Review the learning unit.",
        },
        contentVersion: ids.contentVersion("multiple-choice-property-v1"),
      };

      const evaluation = evaluateQuestion(question, { kind: "multiple-choice", selectedOptionIds });
      if (!evaluation.ok) throw new Error("valid authored multiple-choice rules and submissions evaluate successfully");
      if (evaluation.value.kind !== "evaluated") throw new Error("non-empty multiple-choice submissions produce an evaluation");

      const selected = new Set(selectedOptionIds);
      const containsAllCorrectOptions = correctOptionIds.every((optionId) => selected.has(optionId));
      const expectedResult = selectionMode === "contains-all"
        ? containsAllCorrectOptions
        : containsAllCorrectOptions && selected.size === correctOptionIds.length;

      assert(evaluation.value.result === (expectedResult ? "correct" : "incorrect"), "evaluation exactly follows the authored selection rule");
      assert(evaluation.value.feedback === question.feedback[evaluation.value.result], "evaluation returns feedback for its exact result");
    }),
    { numRuns: 100 },
  );
};

multipleChoiceEvaluationProperty();
