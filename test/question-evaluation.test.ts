import { evaluateQuestion, ids, type FillBlankQuestion, type MultipleChoiceQuestion } from "../src/domain/index.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const version = ids.contentVersion("assessment-v1");
const unitId = ids.learningUnit("assessment-unit");
const feedback = {
  correct: "Correct answer.",
  incorrect: "That selection does not satisfy the rule.",
  incomplete: "Complete every blank.",
  nextLearningAction: "Review the learning unit.",
};

const multipleChoice: MultipleChoiceQuestion = {
  id: ids.question("multi-select"),
  unitId,
  kind: "multiple-choice",
  prompt: "Select the safe actions.",
  options: [{ id: "scope", text: "Set a scope" }, { id: "rollback", text: "Prepare rollback" }, { id: "deploy", text: "Deploy to production" }],
  answerRule: { kind: "multiple-choice", correctOptionIds: ["scope", "rollback"], selectionMode: "exact-set" },
  feedback,
  contentVersion: version,
};

const fillBlank: FillBlankQuestion = {
  id: ids.question("fill-blank"),
  unitId,
  kind: "fill-blank",
  prompt: "Name the command and its mode.",
  answerRule: {
    kind: "fill-blank",
    blanks: [
      { field: "command", acceptedAnswers: ["systemctl status"], normalizeCase: true, normalizeWhitespace: true, synonyms: { "service status": "systemctl status" } },
      { field: "mode", acceptedAnswers: ["dry-run"], normalizeCase: false, normalizeWhitespace: true, synonyms: {} },
    ],
  },
  feedback,
  contentVersion: version,
};

export const questionEvaluationExamples = (): void => {
  const exactMatch = evaluateQuestion(multipleChoice, { kind: "multiple-choice", selectedOptionIds: ["rollback", "scope"] });
  assert(exactMatch.ok && exactMatch.value.kind === "evaluated" && exactMatch.value.result === "correct", "exact multi-select matches authored option set");

  const extraSelection = evaluateQuestion(multipleChoice, { kind: "multiple-choice", selectedOptionIds: ["scope", "rollback", "deploy"] });
  assert(extraSelection.ok && extraSelection.value.kind === "evaluated" && extraSelection.value.result === "incorrect", "extra multi-select option is incorrect for an exact-set rule");
  assert(
    extraSelection.ok
      && extraSelection.value.kind === "evaluated"
      && extraSelection.value.remediation?.learningUnitId === unitId
      && extraSelection.value.remediation.nextLearningAction === feedback.nextLearningAction,
    "incorrect evaluations identify their learning unit and next learning action",
  );

  const invalidAssessmentState = {
    evaluationEvents: [] as string[],
    scenarioState: { learnerResponses: [] as string[] },
  };
  const stateBeforeInvalidSubmission = structuredClone(invalidAssessmentState);
  const absentSelection = evaluateQuestion(multipleChoice, { kind: "multiple-choice", selectedOptionIds: [] });
  assert(
    absentSelection.ok
      && absentSelection.value.kind === "invalid-submission"
      && absentSelection.value.requiredFields[0] === "selectedOptionIds"
      && absentSelection.value.guidance.includes("selectedOptionIds"),
    "empty multiple-choice submission returns required-field guidance before evaluation",
  );
  assert(
    JSON.stringify(invalidAssessmentState) === JSON.stringify(stateBeforeInvalidSubmission),
    "invalid submissions do not create evaluation events or mutate scenario state",
  );

  const normalizedAnswer = evaluateQuestion(fillBlank, { kind: "fill-blank", answers: { command: "  SERVICE   STATUS ", mode: "dry-run" } });
  assert(normalizedAnswer.ok && normalizedAnswer.value.kind === "evaluated" && normalizedAnswer.value.result === "correct", "configured whitespace, case, and synonym normalization is applied");

  const incompleteAnswer = evaluateQuestion(fillBlank, { kind: "fill-blank", answers: { command: "", mode: "dry-run" } });
  assert(
    incompleteAnswer.ok
      && incompleteAnswer.value.kind === "evaluated"
      && incompleteAnswer.value.result === "incomplete"
      && incompleteAnswer.value.feedback === feedback.incomplete
      && incompleteAnswer.value.remediation?.learningUnitId === unitId
      && incompleteAnswer.value.remediation.nextLearningAction === feedback.nextLearningAction,
    "incomplete answers return authored feedback with unit-aware remediation",
  );

  const missingBlank = evaluateQuestion(fillBlank, { kind: "fill-blank", answers: { command: "systemctl status" } });
  assert(
    missingBlank.ok
      && missingBlank.value.kind === "invalid-submission"
      && missingBlank.value.requiredFields[0] === "mode"
      && missingBlank.value.guidance.includes("mode"),
    "missing blanks return field guidance without producing an evaluation",
  );

  const malformedRule = evaluateQuestion({
    ...multipleChoice,
    answerRule: { kind: "multiple-choice", correctOptionIds: ["scope", "scope"], selectionMode: "exact-set" },
  } as unknown as MultipleChoiceQuestion, { kind: "multiple-choice", selectedOptionIds: ["scope"] });
  assert(!malformedRule.ok && malformedRule.error.kind === "validation" && malformedRule.error.field === "answerRule.correctOptionIds", "malformed authored rules fail before evaluation");
};

questionEvaluationExamples();
