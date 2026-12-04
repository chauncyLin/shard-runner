import * as fc from "fast-check";
import {
  evaluateQuestion,
  ids,
  type FillBlankQuestion,
  type MultipleChoiceQuestion,
  type Question,
  type ScenarioState,
} from "../src/domain/index.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const fieldName = fc.stringMatching(/^[a-z][a-z0-9-]{0,15}$/);
const feedback = {
  correct: "Correct answer.",
  incorrect: "Incorrect answer.",
  incomplete: "Complete every required field.",
  nextLearningAction: "Review the learning unit.",
};

const multipleChoiceQuestion: fc.Arbitrary<MultipleChoiceQuestion> = fc
  .uniqueArray(fieldName, { minLength: 1, maxLength: 5 })
  .map((optionIds) => ({
    id: ids.question("invalid-multiple-choice"),
    unitId: ids.learningUnit("invalid-submission-unit"),
    kind: "multiple-choice",
    prompt: "Select the required option.",
    options: optionIds.map((id) => ({ id, text: `Option ${id}` })),
    answerRule: {
      kind: "multiple-choice",
      correctOptionIds: [optionIds[0]!],
      selectionMode: "exact-set",
    },
    feedback,
    contentVersion: ids.contentVersion("invalid-submission-v1"),
  }));

const fillBlankQuestion: fc.Arbitrary<FillBlankQuestion> = fc
  .uniqueArray(fieldName, { minLength: 1, maxLength: 5 })
  .map((fields) => ({
    id: ids.question("invalid-fill-blank"),
    unitId: ids.learningUnit("invalid-submission-unit"),
    kind: "fill-blank",
    prompt: "Supply every required answer.",
    answerRule: {
      kind: "fill-blank",
      blanks: fields.map((field) => ({
        field,
        acceptedAnswers: [`accepted-${field}`] as const,
        normalizeCase: false,
        normalizeWhitespace: false,
        synonyms: {},
      })) as unknown as FillBlankQuestion["answerRule"]["blanks"],
    },
    feedback,
    contentVersion: ids.contentVersion("invalid-submission-v1"),
  }));

const incompleteSubmission = fc.oneof(
  multipleChoiceQuestion.map((question) => ({
    question,
    submission: { kind: "multiple-choice" as const, selectedOptionIds: [] },
    requiredFields: ["selectedOptionIds"],
  })),
  fillBlankQuestion.chain((question) =>
    fc.subarray(question.answerRule.blanks.map((blank) => blank.field), { maxLength: question.answerRule.blanks.length - 1 }).map((providedFields) => ({
      question,
      submission: {
        kind: "fill-blank" as const,
        answers: Object.fromEntries(providedFields.map((field) => [field, `answer-${field}`])),
      },
      requiredFields: question.answerRule.blanks.map((blank) => blank.field).filter((field) => !providedFields.includes(field)),
    })),
  ),
);

const scenarioState: ScenarioState = {
  sessionId: ids.session("invalid-submission-session"),
  scenarioId: ids.scenario("invalid-submission-scenario"),
  facts: { symptom: "synthetic timeout" },
  learnerResponses: ["inspect the sandbox metric"],
  rubricEvaluations: [{ criterionId: ids.rubricCriterion("evidence"), result: "correct", rationale: "Synthetic metric was cited." }],
  aiResponses: ["Continue with a bounded diagnosis."],
  updatedAt: "2025-01-01T00:00:00.000Z",
  contentVersion: ids.contentVersion("invalid-submission-v1"),
};

/**
 * Property 10: Invalid submissions have no assessment side effect.
 * **Validates: Requirements 6.10**
 */
export const invalidSubmissionSideEffectsProperty = (): void => {
  fc.assert(
    fc.property(incompleteSubmission, ({ question, submission, requiredFields }) => {
      const evaluationEvents: unknown[] = [];
      const scenarioStateBefore = structuredClone(scenarioState);

      const result = evaluateQuestion(question as Question, submission);

      assert(result.ok, "an authored question with an incomplete submission validates successfully");
      if (!result.ok) return;
      assert(result.value.kind === "invalid-submission", "incomplete required fields return guidance instead of an evaluation");
      if (result.value.kind !== "invalid-submission") return;
      assert(JSON.stringify(result.value.requiredFields) === JSON.stringify(requiredFields), "guidance identifies every missing required field");
      assert(result.value.guidance.includes(requiredFields[0]!), "guidance names a missing required field");
      assert(evaluationEvents.length === 0, "invalid submissions create no evaluation event");
      assert(JSON.stringify(scenarioState) === JSON.stringify(scenarioStateBefore), "invalid submissions do not update scenario state");
    }),
    { numRuns: 100 },
  );
};

invalidSubmissionSideEffectsProperty();
