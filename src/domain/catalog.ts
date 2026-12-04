import type { DomainError, Result } from "./contracts.js";
import type { KnowledgeDomain, LearningUnit, PrerequisiteEdge } from "./content.js";
import type { ContentVersionId, KnowledgeDomainId, LearningUnitId } from "./identifiers.js";
import type { Question } from "./question.js";
import type { KnowledgeBaseRepository } from "./repositories.js";
import type { SourceRecord } from "./source.js";

export interface DomainView {
  readonly contentVersion: ContentVersionId;
  readonly domain: KnowledgeDomain;
  readonly units: readonly LearningUnit[];
  /** Only prerequisite relationships where both units are displayed. */
  readonly prerequisiteEdges: readonly PrerequisiteEdge[];
}

export interface LearningUnitView {
  readonly contentVersion: ContentVersionId;
  readonly unit: LearningUnit;
  readonly objective: string;
  readonly learningContent: string;
  readonly prerequisiteUnitIds: readonly LearningUnitId[];
  readonly prerequisites: readonly LearningUnit[];
  readonly sources: readonly SourceRecord[];
  readonly questions: readonly Question[];
  readonly scenarioIds: readonly string[];
}

const notFound = (resource: string, id: string): Result<never, DomainError> => ({
  ok: false,
  error: { kind: "not-found", resource, id },
});

/** Reads immutable, published catalog content for one explicit content version. */
export class KnowledgeCatalog {
  public constructor(private readonly repository: KnowledgeBaseRepository) {}

  public async getDomain(versionId: ContentVersionId, domainId: KnowledgeDomainId): Promise<Result<DomainView, DomainError>> {
    const snapshot = await this.repository.getPublished(versionId);
    if (!snapshot.ok) return snapshot;

    const domain = snapshot.value.domains.find((candidate) => candidate.id === domainId);
    if (!domain) return notFound("knowledge-domain", domainId);
    const unitIds = new Set(domain.unitIds);
    const units = snapshot.value.units.filter((unit) => unitIds.has(unit.id));
    const prerequisiteEdges = snapshot.value.prerequisiteEdges.filter(
      (edge) => unitIds.has(edge.fromUnitId) && unitIds.has(edge.toUnitId),
    );
    return { ok: true, value: { contentVersion: snapshot.value.contentVersion, domain, units, prerequisiteEdges } };
  }

  public async getLearningUnit(versionId: ContentVersionId, unitId: LearningUnitId): Promise<Result<LearningUnitView, DomainError>> {
    const snapshot = await this.repository.getPublished(versionId);
    if (!snapshot.ok) return snapshot;

    const unit = snapshot.value.units.find((candidate) => candidate.id === unitId);
    if (!unit) return notFound("learning-unit", unitId);
    const prerequisiteIds = new Set(unit.prerequisiteUnitIds);
    return {
      ok: true,
      value: {
        contentVersion: snapshot.value.contentVersion,
        unit,
        objective: unit.objective,
        learningContent: unit.learningContent,
        prerequisiteUnitIds: unit.prerequisiteUnitIds,
        prerequisites: snapshot.value.units.filter((candidate) => prerequisiteIds.has(candidate.id)),
        sources: snapshot.value.sources.filter((source) => unit.sourceIds.includes(source.id)),
        questions: snapshot.value.questions.filter((question) => unit.questionIds.includes(question.id)),
        scenarioIds: unit.scenarioIds,
      },
    };
  }
}
