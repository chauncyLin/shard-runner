import type { Clock, DomainError, IdGenerator, Result } from "./contracts.js";
import { knowledgeDomainNames, type KnowledgeBaseSnapshot, type KnowledgeDomain, type LearningUnit, type PrerequisiteEdge } from "./content.js";
import { ids, type ContentVersionId, type KnowledgeBaseId, type LearningUnitId } from "./identifiers.js";
import type { PracticeProject } from "./project.js";
import type { Question } from "./question.js";
import type { KnowledgeBaseRepository } from "./repositories.js";
import type { SourceRecord } from "./source.js";
import { validateAnswerRule, validateContentVersionAssociation, validateNonEmptyIdentifier, validatePracticeProject, validateSourceRecord } from "./validation.js";

export interface KnowledgeBaseDraft {
  readonly id: KnowledgeBaseId;
  /** The working version shared by every draft record before publication. */
  readonly contentVersion: ContentVersionId;
  readonly domains: readonly KnowledgeDomain[];
  readonly units: readonly LearningUnit[];
  readonly prerequisiteEdges: readonly PrerequisiteEdge[];
  readonly sources: readonly SourceRecord[];
  readonly questions: readonly Question[];
  readonly scenarioIds: readonly string[];
  readonly projects: readonly PracticeProject[];
}

export interface PublicationDependencies {
  readonly repository: KnowledgeBaseRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

const validationError = (field: string, message: string): Result<never, DomainError> => ({
  ok: false,
  error: { kind: "validation", field, message },
});

const unavailable = (message: string): Result<never, DomainError> => ({
  ok: false,
  error: { kind: "unavailable", message },
});

const success = <Value>(value: Value): Result<Value, DomainError> => ({ ok: true, value });

const unique = <Value>(values: readonly Value[]): boolean => new Set(values).size === values.length;

const validateQuestion = (question: Question, draft: KnowledgeBaseDraft, unitIds: ReadonlySet<LearningUnitId>): Result<Question, DomainError> => {
  const id = validateNonEmptyIdentifier(question.id, "questions.id");
  if (!id.ok) return id;
  if (question.prompt.trim().length === 0) return validationError("questions.prompt", "must not be empty");
  const version = validateContentVersionAssociation(question.contentVersion, draft.contentVersion, "questions.contentVersion");
  if (!version.ok) return version;
  if (!unitIds.has(question.unitId)) return validationError("questions.unitId", "must reference a unit in the draft");
  if (!draft.units.find((unit) => unit.id === question.unitId)?.questionIds.includes(question.id)) {
    return validationError("units.questionIds", "must include every question assigned to the unit");
  }
  const rule = validateAnswerRule(question.answerRule);
  if (!rule.ok) return rule;
  if (question.kind === "multiple-choice") {
    if (question.options.length === 0) return validationError("questions.options", "must contain at least one option");
    const optionIds = question.options.map((option) => option.id);
    if (!unique(optionIds) || optionIds.some((idValue) => idValue.trim().length === 0)) {
      return validationError("questions.options", "must contain unique non-empty option identifiers");
    }
    if (question.answerRule.correctOptionIds.some((optionId) => !optionIds.includes(optionId))) {
      return validationError("questions.answerRule.correctOptionIds", "must reference authored options");
    }
  }
  return success(question);
};

/** Validates a complete draft without mutating repository state. */
export const validateKnowledgeBaseDraft = (draft: KnowledgeBaseDraft): Result<KnowledgeBaseDraft, DomainError> => {
  const draftId = validateNonEmptyIdentifier(draft.id, "knowledgeBase.id");
  if (!draftId.ok) return draftId;
  const draftVersion = validateNonEmptyIdentifier(draft.contentVersion, "knowledgeBase.contentVersion");
  if (!draftVersion.ok) return draftVersion;

  if (draft.domains.length !== knowledgeDomainNames.length) {
    return validationError("domains", "must contain each of the seven required domain names exactly once");
  }
  const domainNames = draft.domains.map((domain) => domain.name);
  if (!unique(domainNames) || knowledgeDomainNames.some((name) => !domainNames.includes(name))) {
    return validationError("domains.name", "must contain each of the seven required domain names exactly once");
  }
  const domainIds = new Set(draft.domains.map((domain) => domain.id));
  if (domainIds.size !== draft.domains.length) return validationError("domains.id", "must be unique");

  const unitIds = new Set(draft.units.map((unit) => unit.id));
  if (unitIds.size !== draft.units.length) return validationError("units.id", "must be unique");
  for (const domain of draft.domains) {
    if (domain.description.trim().length === 0) return validationError("domains.description", "must not be empty");
    if (domain.unitIds.some((unitId) => !unitIds.has(unitId))) return validationError("domains.unitIds", "must reference draft units");
  }

  for (const unit of draft.units) {
    for (const [field, value] of [["units.id", unit.id], ["units.topic", unit.topic], ["units.objective", unit.objective], ["units.learningContent", unit.learningContent]] as const) {
      const valid = validateNonEmptyIdentifier(value, field);
      if (!valid.ok) return valid;
    }
    const version = validateContentVersionAssociation(unit.contentVersion, draft.contentVersion, "units.contentVersion");
    if (!version.ok) return version;
    if (unit.domainIds.some((domainId) => !domainIds.has(domainId))) return validationError("units.domainIds", "must reference draft domains");
    if (unit.prerequisiteUnitIds.some((unitId) => !unitIds.has(unitId))) return validationError("units.prerequisiteUnitIds", "must reference units in the same draft version");
  }

  const sourceIds = new Set(draft.sources.map((source) => source.id));
  if (sourceIds.size !== draft.sources.length) return validationError("sources.id", "must be unique");
  for (const source of draft.sources) {
    const valid = validateSourceRecord(source);
    if (!valid.ok) return valid;
    const version = validateContentVersionAssociation(source.contentVersion, draft.contentVersion, "sources.contentVersion");
    if (!version.ok) return version;
    if (source.supportedUnitIds.some((unitId) => !unitIds.has(unitId))) return validationError("sources.supportedUnitIds", "must reference draft units");
  }
  for (const unit of draft.units) {
    if (unit.sourceIds.length === 0 || unit.sourceIds.some((sourceId) => !sourceIds.has(sourceId))) {
      return validationError("units.sourceIds", "must contain source records from the draft");
    }
    if (unit.sourceIds.some((sourceId) => !draft.sources.find((source) => source.id === sourceId)?.supportedUnitIds.includes(unit.id))) {
      return validationError("sources.supportedUnitIds", "must support every unit that cites the source");
    }
  }

  const questionIds = new Set(draft.questions.map((question) => question.id));
  if (questionIds.size !== draft.questions.length) return validationError("questions.id", "must be unique");
  for (const question of draft.questions) {
    const valid = validateQuestion(question, draft, unitIds);
    if (!valid.ok) return valid;
  }
  for (const unit of draft.units) {
    if (unit.questionIds.some((questionId) => !questionIds.has(questionId))) return validationError("units.questionIds", "must reference draft questions");
  }

  const edges = new Set<string>();
  for (const edge of draft.prerequisiteEdges) {
    if (!unitIds.has(edge.fromUnitId) || !unitIds.has(edge.toUnitId)) return validationError("prerequisiteEdges", "must reference units in the same draft version");
    const edgeKey = `${edge.fromUnitId}\u0000${edge.toUnitId}`;
    if (edges.has(edgeKey)) return validationError("prerequisiteEdges", "must not contain duplicate edges");
    edges.add(edgeKey);
    if (!draft.units.find((unit) => unit.id === edge.toUnitId)?.prerequisiteUnitIds.includes(edge.fromUnitId)) {
      return validationError("prerequisiteEdges", "must match the target unit prerequisite list");
    }
  }
  const adjacency = new Map<LearningUnitId, LearningUnitId[]>();
  for (const id of unitIds) adjacency.set(id, []);
  for (const edge of draft.prerequisiteEdges) adjacency.get(edge.fromUnitId)?.push(edge.toUnitId);
  const visiting = new Set<LearningUnitId>();
  const visited = new Set<LearningUnitId>();
  const visit = (unitId: LearningUnitId): boolean => {
    if (visiting.has(unitId)) return true;
    if (visited.has(unitId)) return false;
    visiting.add(unitId);
    const cyclic = adjacency.get(unitId)?.some(visit) ?? false;
    visiting.delete(unitId);
    visited.add(unitId);
    return cyclic;
  };
  if ([...unitIds].some(visit)) return validationError("prerequisiteEdges", "must not contain a cycle");

  const projectIds = new Set(draft.projects.map((project) => project.id));
  if (projectIds.size !== draft.projects.length) return validationError("projects.id", "must be unique");
  for (const project of draft.projects) {
    const valid = validatePracticeProject(project);
    if (!valid.ok) return valid;
    const version = validateContentVersionAssociation(project.contentVersion, draft.contentVersion, "projects.contentVersion");
    if (!version.ok) return version;
    if (project.referencedUnitIds.some((unitId) => !unitIds.has(unitId))) return validationError("projects.referencedUnitIds", "must reference draft units");
    if (project.referencedQuestionIds.some((questionId) => !questionIds.has(questionId))) return validationError("projects.referencedQuestionIds", "must reference draft questions");
    if (project.referencedSourceIds.some((sourceId) => !sourceIds.has(sourceId))) return validationError("projects.referencedSourceIds", "must reference draft sources");
  }
  return success(draft);
};

const publishedSnapshot = (draft: KnowledgeBaseDraft, contentVersion: ContentVersionId, publishedAt: string): KnowledgeBaseSnapshot => ({
  id: draft.id,
  contentVersion,
  status: "published",
  publishedAt,
  domains: structuredClone(draft.domains),
  units: draft.units.map((unit) => ({ ...structuredClone(unit), contentVersion })),
  prerequisiteEdges: structuredClone(draft.prerequisiteEdges),
  sources: draft.sources.map((source) => ({ ...structuredClone(source), contentVersion })),
  questions: draft.questions.map((question) => ({ ...structuredClone(question), contentVersion })),
  sourceIds: draft.sources.map((source) => source.id),
  questionIds: draft.questions.map((question) => question.id),
  scenarioIds: structuredClone(draft.scenarioIds) as KnowledgeBaseSnapshot["scenarioIds"],
  projectIds: draft.projects.map((project) => project.id),
});

/** Publishes a validated draft as a new immutable snapshot. */
export class KnowledgeBasePublisher {
  public constructor(private readonly dependencies: PublicationDependencies) {}

  public async publish(draft: KnowledgeBaseDraft): Promise<Result<KnowledgeBaseSnapshot, DomainError>> {
    const validation = validateKnowledgeBaseDraft(draft);
    if (!validation.ok) return validation;

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const contentVersion = ids.contentVersion(this.dependencies.idGenerator.next("content-version"));
      const existing = await this.dependencies.repository.getPublished(contentVersion);
      if (existing.ok) continue;
      if (existing.error.kind !== "not-found") return existing;
      const snapshot = publishedSnapshot(draft, contentVersion, this.dependencies.clock.now());
      const saved = await this.dependencies.repository.savePublished(snapshot);
      if (saved.ok || saved.error.kind !== "conflict") return saved;
    }
    return unavailable("could not allocate a distinct content version");
  }
}
