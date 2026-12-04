import type { ContentVersionId, EvaluationEventId, LearnerId, LearningUnitId, QuestionId } from "./identifiers.js";
import type { EvaluationResult } from "./question.js";

export interface EvaluationEvent {
  readonly id: EvaluationEventId;
  readonly learnerId: LearnerId;
  readonly response: string;
  readonly responseRedacted: boolean;
  readonly questionId: QuestionId;
  readonly unitId: LearningUnitId;
  readonly validity: "valid" | "invalid";
  readonly result: EvaluationResult;
  readonly evaluator: Readonly<{ type: "rule" | "ai" | "human"; version: string }>;
  readonly feedback: string;
  readonly completedAt: string;
  readonly contentVersion: ContentVersionId;
}
