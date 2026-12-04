import type { DomainError, Result } from "./contracts.js";
import type { ContentVersionId, EvaluationEventId, LearnerId, PracticeProjectId, ProjectRunId } from "./identifiers.js";
import type { KnowledgeBaseSnapshot } from "./content.js";
import type { EvaluationEvent } from "./audit.js";
import type { CompetencyAssessment, LearnerProfile } from "./learner.js";
import type { ProjectRun } from "./project.js";
import type { ReviewActivity, ReviewDecision, ReviewQueueRepository } from "./review.js";

export interface KnowledgeBaseRepository {
  getPublished(version: ContentVersionId): Promise<Result<KnowledgeBaseSnapshot, DomainError>>;
  savePublished(snapshot: KnowledgeBaseSnapshot): Promise<Result<KnowledgeBaseSnapshot, DomainError>>;
}

export interface LearnerProfileRepository {
  get(learnerId: LearnerId, version: ContentVersionId): Promise<Result<LearnerProfile, DomainError>>;
  save(profile: LearnerProfile): Promise<Result<LearnerProfile, DomainError>>;
}

export interface EvaluationLedger {
  append(event: EvaluationEvent): Promise<Result<EvaluationEvent, DomainError>>;
  get(eventId: EvaluationEventId): Promise<Result<EvaluationEvent, DomainError>>;
}

export interface CompetencyAssessmentRepository {
  listForLearner(learnerId: LearnerId, version: ContentVersionId): Promise<readonly CompetencyAssessment[]>;
  save(assessment: CompetencyAssessment): Promise<Result<CompetencyAssessment, DomainError>>;
}

export interface ProjectRunRepository {
  get(runId: ProjectRunId): Promise<Result<ProjectRun, DomainError>>;
  save(run: ProjectRun): Promise<Result<ProjectRun, DomainError>>;
  findByProject(projectId: PracticeProjectId): Promise<readonly ProjectRun[]>;
}

export interface ReviewActivityRepository {
  get(activityId: import("./identifiers.js").ReviewActivityId): Promise<Result<ReviewActivity, DomainError>>;
  listScheduled(learnerId: LearnerId, version: ContentVersionId): Promise<readonly ReviewActivity[]>;
  save(activity: ReviewActivity): Promise<Result<ReviewActivity, DomainError>>;
}

export interface ReviewDecisionLedger {
  append(decision: ReviewDecision): Promise<Result<ReviewDecision, DomainError>>;
}

export type { ReviewQueueRepository };
