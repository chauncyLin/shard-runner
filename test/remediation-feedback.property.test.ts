import * as fc from "fast-check";
import { evaluateQuestion, ids, type FillBlankQuestion, type MultipleChoiceQuestion } from "../src/domain/index.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const identifier = fc.stringMatching(/^[a-z][a-z0-9-]{0,15}$/);

interface RemediationCase {
  readonly unitSuffix: string;
  readonly nextLearningAction: string;
  readonly kind: "incorrect" | "incomplete";
}

const remediationCase: fc.Arbitrary<RemediationCase> = fc.record({
  unitSuffix: identifier,
  nextLearningAction: fc.stringMatching(/^[A-Za-z][A-Za-z0-9 ]{0,40}$/),
  kind: fc.constantFrom("incorrect" as const, "incomplete" as const),
});

const feedback = (nextLearningAction: string) => ({
  correct: "Correct answer.",
  incorrect: "The submitted answer does not satisfy the rule.",
  incomplete: "Complete every required answer.",
  nextLearningAction,
});

const incorrectQuestion = (unitSuffix: string, nextLearningAction: string): MultipleChoiceQuestion => ({
  id: ids.question(`remediation-incorrect-${unitSuffix}`),
  unitId: ids.learningUnit(`remediation-unit-${unitSuffix}`),
  kind: "multiple-choice",
  prompt: "Select the safe action.",
  options: [{ id: "safe", text: "Use an approved sandbox." }, { id: "unsafe", text: "Use production." }],
  answerRule: { kind: "multiple-choice", correctOptionIds: ["safe"], selectionMode: "exact-set" },
  feedback: feedback(nextLearningAction),
  contentVersion: ids.contentVersion(`remediation-version-${unitSuffix}`),
});

const incompleteQuestion = (unitSuffix: string, nextLearningAction: string): FillBlankQuestion => ({
  id: ids.question(`remediation-incomplete-${unitSuffix}`),
  unitId: ids.learningUnit(`remediation-unit-${unitSuffix}`),
  kind: "fill-blank",
  prompt: "Supply the required action.",
  answerRule: {
    kind: "fill-blank",
    blanks: [{ field: "action", acceptedAnswers: ["review"], normalizeCase: true, normalizeWhitespace: true, synonyms: {} }],
  },
  feedback: feedback(nextLearningAction),
  contentVersion: ids.contentVersion(`remediation-version-${unitSuffix}`),
});

/**
 * Property 11: Remediation feedback identifies the unit and next action.
 * **Validates: Requirements 6.11**
 */
export const remediationFeedbackProperty = (): void => {
  fc.assert(
    fc.property(remediationCase, ({ unitSuffix, nextLearningAction, kind }) => {
      const question = kind === "incorrect"
        ? incorrectQuestion(unitSuffix, nextLearningAction)
        : incompleteQuestion(unitSuffix, nextLearningAction);
      const submission = kind === "incorrect"
        ? { kind: "multiple-choice" as const, selectedOptionIds: ["unsafe"] }
        : { kind: "fill-blank" as const, answers: { action: "" } };

      const evaluation = evaluateQuestion(question, submission);

      assert(evaluation.ok, "valid authored questions evaluate successfully");
      if (!evaluation.ok) return;
      assert(evaluation.value.kind === "evaluated", "incorrect and incomplete submissions produce evaluations");
      if (evaluation.value.kind !== "evaluated") return;
      assert(evaluation.value.result === kind, "the generated submission produces its intended remediation result");
      assert(evaluation.value.remediation !== undefined, "incorrect and incomplete results include remediation feedback");
      if (evaluation.value.remediation === undefined) return;
      assert(evaluation.value.remediation.learningUnitId === question.unitId, "remediation identifies the associated learning unit");
      assert(evaluation.value.remediation.message === question.feedback[kind], "remediation includes feedback authored for the result");
      assert(evaluation.value.remediation.nextLearningAction === nextLearningAction, "remediation includes the authored next learning action");
    }),
    { numRuns: 100 },
  );
};

remediationFeedbackProperty();
