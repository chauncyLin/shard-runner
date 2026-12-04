import type { CompetencyAssessmentId, ContentVersionId, EvaluationEventId, LearnerId, LearningUnitId, PracticeProjectId, ProjectRunId, QuestionId, ReviewActivityId } from "./identifiers.js";
import type { EvaluationResult } from "./question.js";

export interface LearnerProfile {
  readonly learnerId: LearnerId;
  readonly activeContentVersion: ContentVersionId;
  readonly completedUnitIds: readonly LearningUnitId[];
  readonly evaluationIds: readonly EvaluationEventId[];
  readonly competencyIds: readonly CompetencyAssessmentId[];
  readonly reviewIds: readonly ReviewActivityId[];
  readonly completedProjectRunIds: readonly ProjectRunId[];
}

export interface CompetencyAssessment {
  readonly id: CompetencyAssessmentId;
  readonly learnerId: LearnerId;
  readonly unitId: LearningUnitId;
  readonly evaluatedQuestionIds: readonly [QuestionId, ...QuestionId[]];
  readonly correctQuestionCount: number;
  readonly evaluatedQuestionCount: number;
  readonly score: number;
  readonly assessedAt: string;
  readonly contentVersion: ContentVersionId;
}

export interface ProjectCompletionRecord {
  readonly projectId: PracticeProjectId;
  readonly projectRunId: ProjectRunId;
  readonly completedAt: string;
  readonly contentVersion: ContentVersionId;
}

export type AssessmentOutcome = Readonly<{ kind: "scored"; assessment: CompetencyAssessment }> | Readonly<{ kind: "unscorable"; unitId: LearningUnitId; reason: string }>;
export type RecordedEvaluationSummary = Readonly<{ questionId: QuestionId; result: EvaluationResult }>;
