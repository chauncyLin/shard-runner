import type { DomainError, Result } from "./contracts.js";
import type {
  EvaluationResult,
  FillBlankQuestion,
  FillBlankRule,
  LearnerSubmission,
  MultipleChoiceQuestion,
  Question,
} from "./question.js";
import { validateAnswerRule } from "./validation.js";

export interface RemediationFeedback {
  readonly learningUnitId: Question["unitId"];
  readonly message: string;
  readonly nextLearningAction: string;
}

export interface EvaluatedQuestion {
  readonly kind: "evaluated";
  readonly result: EvaluationResult;
  readonly feedback: string;
  /** Present only for incorrect or incomplete results that require remediation. */
  readonly remediation: RemediationFeedback | undefined;
}

export interface InvalidQuestionSubmission {
  readonly kind: "invalid-submission";
  readonly requiredFields: readonly string[];
  readonly guidance: string;
}

/**
 * The pure, deterministic result of applying a Question's authored answer rule.
 * Invalid submissions deliberately do not contain an evaluation result so callers
 * can avoid recording an evaluation event.
 */
export type QuestionEvaluation = EvaluatedQuestion | InvalidQuestionSubmission;

const success = <Value>(value: Value): Result<Value, DomainError> => ({ ok: true, value });
const failure = (field: string, message: string): Result<never, DomainError> => ({
  ok: false,
  error: { kind: "validation", field, message },
});

export const composeRemediationFeedback = (
  question: Question,
  result: EvaluationResult,
): RemediationFeedback | undefined => {
  if (result === "correct") return undefined;
  return {
    learningUnitId: question.unitId,
    message: question.feedback[result],
    nextLearningAction: question.feedback.nextLearningAction,
  };
};

const invalidSubmission = (requiredFields: readonly string[]): InvalidQuestionSubmission => ({
  kind: "invalid-submission",
  requiredFields,
  guidance: `Provide the required answer fields: ${requiredFields.join(", ")}.`,
});

const evaluation = (question: Question, result: EvaluationResult): EvaluatedQuestion => ({
  kind: "evaluated",
  result,
  feedback: question.feedback[result],
  remediation: composeRemediationFeedback(question, result),
});

const normalize = (value: string, rule: FillBlankRule["blanks"][number]): string => {
  let normalized = value;
  if (rule.normalizeWhitespace) normalized = normalized.trim().replace(/\s+/g, " ");
  if (rule.normalizeCase) normalized = normalized.toLocaleLowerCase();
  return normalized;
};

const acceptedAnswer = (answer: string, rule: FillBlankRule["blanks"][number]): boolean => {
  const normalizedAnswer = normalize(answer, rule);
  const normalizedSynonyms = new Map(
    Object.entries(rule.synonyms).map(([synonym, canonicalAnswer]) => [
      normalize(synonym, rule),
      normalize(canonicalAnswer, rule),
    ]),
  );
  const canonicalAnswer = normalizedSynonyms.get(normalizedAnswer) ?? normalizedAnswer;
  return rule.acceptedAnswers.some((accepted) => normalize(accepted, rule) === canonicalAnswer);
};

const evaluateMultipleChoice = (
  question: MultipleChoiceQuestion,
  submission: Extract<LearnerSubmission, { kind: "multiple-choice" }>,
): QuestionEvaluation => {
  if (submission.selectedOptionIds.length === 0) {
    return invalidSubmission(["selectedOptionIds"]);
  }

  const selected = new Set(submission.selectedOptionIds);
  const correct = new Set(question.answerRule.correctOptionIds);
  const containsAll = [...correct].every((optionId) => selected.has(optionId));
  const isCorrect = question.answerRule.selectionMode === "contains-all"
    ? containsAll
    : containsAll && selected.size === correct.size;
  return evaluation(question, isCorrect ? "correct" : "incorrect");
};

const evaluateFillBlank = (
  question: FillBlankQuestion,
  submission: Extract<LearnerSubmission, { kind: "fill-blank" }>,
): QuestionEvaluation => {
  const missingFields = question.answerRule.blanks
    .map((blank) => blank.field)
    .filter((field) => !(field in submission.answers));
  if (missingFields.length > 0) return invalidSubmission(missingFields);

  const blankResults = question.answerRule.blanks.map((blank) => {
    const answer = submission.answers[blank.field]!;
    return answer.trim().length === 0 ? "incomplete" : acceptedAnswer(answer, blank) ? "correct" : "incorrect";
  });
  const result: EvaluationResult = blankResults.includes("incomplete")
    ? "incomplete"
    : blankResults.every((value) => value === "correct") ? "correct" : "incorrect";
  return evaluation(question, result);
};

/** Evaluates objective questions without persistence or any external side effect. */
export const evaluateQuestion = (
  question: Question,
  submission: LearnerSubmission,
): Result<QuestionEvaluation, DomainError> => {
  const validRule = validateAnswerRule(question.answerRule);
  if (!validRule.ok) return validRule;
  if (question.kind !== submission.kind) {
    return failure("submission.kind", `must match ${question.kind} question`);
  }
  if (question.kind === "multiple-choice" && submission.kind === "multiple-choice") {
    return success(evaluateMultipleChoice(question, submission));
  }
  if (question.kind === "fill-blank" && submission.kind === "fill-blank") {
    return success(evaluateFillBlank(question, submission));
  }
  return failure("submission.kind", `must match ${question.kind} question`);
};
