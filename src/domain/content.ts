import type { ContentVersionId, KnowledgeBaseId, KnowledgeDomainId, LearningUnitId, PracticeProjectId, QuestionId, ScenarioId, SourceRecordId } from "./identifiers.js";
import type { Question } from "./question.js";
import type { SourceRecord } from "./source.js";

export const knowledgeDomainNames = [
  "linux-operations",
  "storage-layer",
  "compute-layer",
  "component-layer",
  "stability-assurance",
  "ai-capability",
] as const;
export type KnowledgeDomainName = (typeof knowledgeDomainNames)[number];

export type EvidenceType = "metric" | "log" | "trace" | "alert" | "configuration-record" | "operating-system-event";
export type ContentStatus = "draft" | "published" | "retired";

export interface KnowledgeDomain {
  readonly id: KnowledgeDomainId;
  readonly name: KnowledgeDomainName;
  readonly description: string;
  readonly unitIds: readonly LearningUnitId[];
}

export interface PrerequisiteEdge {
  readonly fromUnitId: LearningUnitId;
  readonly toUnitId: LearningUnitId;
  readonly rationale?: string;
}

interface LearningUnitBase {
  readonly id: LearningUnitId;
  readonly topic: string;
  readonly objective: string;
  readonly learningContent: string;
  readonly sourceIds: readonly SourceRecordId[];
  readonly contentVersion: ContentVersionId;
  readonly prerequisiteUnitIds: readonly LearningUnitId[];
  readonly questionIds: readonly QuestionId[];
  readonly scenarioIds: readonly ScenarioId[];
  readonly capabilityTags: readonly string[];
  readonly safetyNotes: readonly string[];
}

export interface GeneralLearningUnit extends LearningUnitBase {
  readonly specialization: "general";
  readonly domainIds: readonly [KnowledgeDomainId, ...KnowledgeDomainId[]];
}

export interface AlluxioLearningUnit extends LearningUnitBase {
  readonly specialization: "alluxio";
  readonly domainIds: readonly [KnowledgeDomainId, ...KnowledgeDomainId[]];
  readonly alluxioClassification: "storage" | "compute" | "storage-and-compute";
}

type OneToFive<T> =
  | readonly [T]
  | readonly [T, T]
  | readonly [T, T, T]
  | readonly [T, T, T, T]
  | readonly [T, T, T, T, T];

export interface FaultLocalizationLearningUnit extends LearningUnitBase {
  readonly specialization: "fault-localization";
  readonly domainIds: readonly [KnowledgeDomainId, ...KnowledgeDomainId[]];
  readonly evidenceTypes: OneToFive<EvidenceType>;
}

export type LearningUnit = GeneralLearningUnit | AlluxioLearningUnit | FaultLocalizationLearningUnit;

export interface KnowledgeBaseSnapshot {
  readonly id: KnowledgeBaseId;
  readonly contentVersion: ContentVersionId;
  readonly status: ContentStatus;
  readonly publishedAt?: string;
  readonly domains: readonly KnowledgeDomain[];
  readonly units: readonly LearningUnit[];
  readonly prerequisiteEdges: readonly PrerequisiteEdge[];
  /** Published source records retained for version-pinned unit views. */
  readonly sources: readonly SourceRecord[];
  /** Published question material retained for version-pinned unit views. */
  readonly questions: readonly Question[];
  readonly sourceIds: readonly SourceRecordId[];
  readonly questionIds: readonly QuestionId[];
  readonly scenarioIds: readonly ScenarioId[];
  readonly projectIds: readonly PracticeProjectId[];
}

export type KnowledgeBase = KnowledgeBaseSnapshot;
