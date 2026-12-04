declare const brand: unique symbol;

type Brand<Value, Name extends string> = Value & { readonly [brand]: Name };

export type ContentVersionId = Brand<string, "ContentVersionId">;
export type KnowledgeBaseId = Brand<string, "KnowledgeBaseId">;
export type KnowledgeDomainId = Brand<string, "KnowledgeDomainId">;
export type LearningUnitId = Brand<string, "LearningUnitId">;
export type SourceRecordId = Brand<string, "SourceRecordId">;
export type QuestionId = Brand<string, "QuestionId">;
export type ScenarioId = Brand<string, "ScenarioId">;
export type PracticeProjectId = Brand<string, "PracticeProjectId">;
export type LearnerId = Brand<string, "LearnerId">;
export type EvaluationEventId = Brand<string, "EvaluationEventId">;
export type CompetencyAssessmentId = Brand<string, "CompetencyAssessmentId">;
export type ReviewActivityId = Brand<string, "ReviewActivityId">;
export type ProjectRunId = Brand<string, "ProjectRunId">;
export type ProjectArtifactId = Brand<string, "ProjectArtifactId">;
export type ReviewDecisionId = Brand<string, "ReviewDecisionId">;
export type SessionId = Brand<string, "SessionId">;
export type RubricCriterionId = Brand<string, "RubricCriterionId">;
export type IdempotencyKey = Brand<string, "IdempotencyKey">;

export type IsoTimestamp = Brand<string, "IsoTimestamp">;
export type Url = Brand<string, "Url">;
export type Checksum = Brand<string, "Checksum">;

export const ids = {
  contentVersion: (value: string): ContentVersionId => value as ContentVersionId,
  knowledgeBase: (value: string): KnowledgeBaseId => value as KnowledgeBaseId,
  knowledgeDomain: (value: string): KnowledgeDomainId => value as KnowledgeDomainId,
  learningUnit: (value: string): LearningUnitId => value as LearningUnitId,
  sourceRecord: (value: string): SourceRecordId => value as SourceRecordId,
  question: (value: string): QuestionId => value as QuestionId,
  scenario: (value: string): ScenarioId => value as ScenarioId,
  practiceProject: (value: string): PracticeProjectId => value as PracticeProjectId,
  learner: (value: string): LearnerId => value as LearnerId,
  evaluationEvent: (value: string): EvaluationEventId => value as EvaluationEventId,
  competencyAssessment: (value: string): CompetencyAssessmentId => value as CompetencyAssessmentId,
  reviewActivity: (value: string): ReviewActivityId => value as ReviewActivityId,
  projectRun: (value: string): ProjectRunId => value as ProjectRunId,
  projectArtifact: (value: string): ProjectArtifactId => value as ProjectArtifactId,
  reviewDecision: (value: string): ReviewDecisionId => value as ReviewDecisionId,
  session: (value: string): SessionId => value as SessionId,
  rubricCriterion: (value: string): RubricCriterionId => value as RubricCriterionId,
  idempotencyKey: (value: string): IdempotencyKey => value as IdempotencyKey,
  timestamp: (value: string): IsoTimestamp => value as IsoTimestamp,
  url: (value: string): Url => value as Url,
  checksum: (value: string): Checksum => value as Checksum,
} as const;
