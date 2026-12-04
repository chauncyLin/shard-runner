import type { ContentVersionId, LearningUnitId, QuestionId } from "./identifiers.js";

export type EvaluationResult = "correct" | "incorrect" | "incomplete";

export interface FeedbackTemplate {
  readonly correct: string;
  readonly incorrect: string;
  readonly incomplete: string;
  readonly nextLearningAction: string;
}

export interface MultipleChoiceRule {
  readonly kind: "multiple-choice";
  readonly correctOptionIds: readonly [string, ...string[]];
  readonly selectionMode: "exact-set" | "contains-all";
}

export interface FillBlankRule {
  readonly kind: "fill-blank";
  readonly blanks: readonly [
    Readonly<{
      field: string;
      acceptedAnswers: readonly [string, ...string[]];
      normalizeCase: boolean;
      normalizeWhitespace: boolean;
      synonyms: Readonly<Record<string, string>>;
    }>,
    ...Readonly<{
      field: string;
      acceptedAnswers: readonly [string, ...string[]];
      normalizeCase: boolean;
      normalizeWhitespace: boolean;
      synonyms: Readonly<Record<string, string>>;
    }>[]
  ];
}

export type AnswerEvaluationRule = MultipleChoiceRule | FillBlankRule;

interface QuestionBase {
  readonly id: QuestionId;
  readonly unitId: LearningUnitId;
  readonly prompt: string;
  readonly feedback: FeedbackTemplate;
  readonly contentVersion: ContentVersionId;
}

export interface MultipleChoiceQuestion extends QuestionBase {
  readonly kind: "multiple-choice";
  readonly options: readonly Readonly<{ id: string; text: string }>[];
  readonly answerRule: MultipleChoiceRule;
}

export interface FillBlankQuestion extends QuestionBase {
  readonly kind: "fill-blank";
  readonly answerRule: FillBlankRule;
}

export type Question = MultipleChoiceQuestion | FillBlankQuestion;

export type LearnerSubmission =
  | Readonly<{ kind: "multiple-choice"; selectedOptionIds: readonly string[] }>
  | Readonly<{ kind: "fill-blank"; answers: Readonly<Record<string, string>> }>
  | Readonly<{ kind: "scenario"; response: string }>;
