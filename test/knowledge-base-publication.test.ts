import { knowledgeDomainNames, type KnowledgeBaseDraft, KnowledgeBasePublisher, validateKnowledgeBaseDraft } from "../src/domain/index.js";
import { ids } from "../src/domain/identifiers.js";
import { InMemoryKnowledgeBaseRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const draftVersion = ids.contentVersion("draft-v1");
const linuxDomainId = ids.knowledgeDomain("linux-operations");
const unitId = ids.learningUnit("linux-performance");
const sourceId = ids.sourceRecord("linux-source");

const createDraft = (): KnowledgeBaseDraft => ({
  id: ids.knowledgeBase("operations-catalog"),
  contentVersion: draftVersion,
  domains: knowledgeDomainNames.map((name) => ({
    id: name === "linux-operations" ? linuxDomainId : ids.knowledgeDomain(name),
    name,
    description: `${name} learning`,
    unitIds: name === "linux-operations" ? [unitId] : [],
  })),
  units: [{
    id: unitId,
    topic: "Linux performance",
    objective: "Diagnose a constrained resource",
    learningContent: "Use resource telemetry in a sandbox.",
    sourceIds: [sourceId],
    contentVersion: draftVersion,
    prerequisiteUnitIds: [],
    questionIds: [],
    scenarioIds: [],
    capabilityTags: [],
    safetyNotes: ["Use a non-production environment."],
    specialization: "general",
    domainIds: [linuxDomainId],
  }],
  prerequisiteEdges: [],
  sources: [{
    id: sourceId,
    title: "Linux manual",
    url: ids.url("https://example.test/linux"),
    versionOrPublicationDate: "2025-01-01",
    retrievedAt: "2025-01-02T00:00:00.000Z",
    supportedUnitIds: [unitId],
    supportedProjectIds: [],
    contentVersion: draftVersion,
  }],
  questions: [],
  scenarioIds: [],
  projects: [],
});

export const publicationExamples = async (): Promise<void> => {
  const repository = new InMemoryKnowledgeBaseRepository();
  let next = 1;
  const publisher = new KnowledgeBasePublisher({
    repository,
    clock: { now: () => ids.timestamp("2025-01-03T00:00:00.000Z") },
    idGenerator: { next: () => `published-v${next++}` },
  });

  const draft = createDraft();
  const first = await publisher.publish(draft);
  assert(first.ok && first.value.contentVersion === ids.contentVersion("published-v1"), "publication assigns a generated content version");
  if (!first.ok) return;

  const storedFirst = await repository.getPublished(first.value.contentVersion);
  assert(storedFirst.ok && storedFirst.value.units[0]?.contentVersion === first.value.contentVersion, "published units are pinned to the generated version");
  (draft.units[0] as { topic: string }).topic = "mutated draft topic";
  const unchangedFirst = await repository.getPublished(first.value.contentVersion);
  assert(unchangedFirst.ok && unchangedFirst.value.units[0]?.topic === "Linux performance", "published snapshots do not change with later draft mutation");

  const second = await publisher.publish(createDraft());
  assert(second.ok && second.value.contentVersion !== first.value.contentVersion, "each publication receives a distinct version");

  const invalidBase = createDraft();
  const invalid: KnowledgeBaseDraft = { ...invalidBase, sources: [{ ...invalidBase.sources[0]!, title: "" }] };
  const beforeInvalid = await repository.getPublished(ids.contentVersion("published-v3"));
  const rejected = await publisher.publish(invalid);
  const afterInvalid = await repository.getPublished(ids.contentVersion("published-v3"));
  assert(!rejected.ok && rejected.error.kind === "validation" && rejected.error.field === "source.title", "source metadata errors are field-level validation errors");
  assert(!beforeInvalid.ok && !afterInvalid.ok, "invalid publication creates no version");

  const cycleBase = createDraft();
  const cycle: KnowledgeBaseDraft = {
    ...cycleBase,
    units: [{ ...cycleBase.units[0]!, prerequisiteUnitIds: [unitId] }],
    prerequisiteEdges: [{ fromUnitId: unitId, toUnitId: unitId }],
  };
  const cycleResult = validateKnowledgeBaseDraft(cycle);
  assert(!cycleResult.ok && cycleResult.error.kind === "validation" && cycleResult.error.field === "prerequisiteEdges", "cyclic prerequisite graphs are rejected");
};

void publicationExamples();
