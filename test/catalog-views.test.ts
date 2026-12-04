import { KnowledgeCatalog, KnowledgeBasePublisher, knowledgeDomainNames, type KnowledgeBaseDraft } from "../src/domain/index.js";
import { ids } from "../src/domain/identifiers.js";
import { InMemoryEvaluationLedger, InMemoryKnowledgeBaseRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const draftVersion = ids.contentVersion("draft-catalog");
const linuxDomainId = ids.knowledgeDomain("linux-operations");
const performanceId = ids.learningUnit("linux-performance");
const systemdId = ids.learningUnit("systemd");
const sourceId = ids.sourceRecord("linux-source");
const questionId = ids.question("performance-question");
const scenarioId = ids.scenario("service-scenario");

const createDraft = (): KnowledgeBaseDraft => ({
  id: ids.knowledgeBase("catalog"),
  contentVersion: draftVersion,
  domains: knowledgeDomainNames.map((name) => ({
    id: name === "linux-operations" ? linuxDomainId : ids.knowledgeDomain(name),
    name,
    description: `${name} learning`,
    unitIds: name === "linux-operations" ? [performanceId, systemdId] : [],
  })),
  units: [
    {
      id: performanceId, topic: "Linux performance", objective: "Diagnose resource pressure", learningContent: "Inspect CPU and memory telemetry.",
      sourceIds: [sourceId], contentVersion: draftVersion, prerequisiteUnitIds: [], questionIds: [questionId], scenarioIds: [],
      capabilityTags: [], safetyNotes: ["Use a sandbox."], specialization: "general", domainIds: [linuxDomainId],
    },
    {
      id: systemdId, topic: "systemd", objective: "Recover a service", learningContent: "Inspect service state.",
      sourceIds: [sourceId], contentVersion: draftVersion, prerequisiteUnitIds: [performanceId], questionIds: [], scenarioIds: [scenarioId],
      capabilityTags: [], safetyNotes: ["Use a sandbox."], specialization: "general", domainIds: [linuxDomainId],
    },
  ],
  prerequisiteEdges: [{ fromUnitId: performanceId, toUnitId: systemdId }],
  sources: [{
    id: sourceId, title: "Linux manual", url: ids.url("https://example.test/linux"), versionOrPublicationDate: "2025-01-01",
    retrievedAt: "2025-01-02T00:00:00.000Z", supportedUnitIds: [performanceId, systemdId], supportedProjectIds: [], contentVersion: draftVersion,
  }],
  questions: [{
    id: questionId, unitId: performanceId, kind: "multiple-choice", prompt: "Which command reports CPU activity?",
    options: [{ id: "a", text: "sar" }], answerRule: { kind: "multiple-choice", correctOptionIds: ["a"], selectionMode: "exact-set" },
    feedback: { correct: "Correct", incorrect: "Try again", incomplete: "Select an answer", nextLearningAction: "Review telemetry" }, contentVersion: draftVersion,
  }],
  scenarioIds: ["service-scenario"],
  projects: [],
});

export const catalogViewExamples = async (): Promise<void> => {
  const repository = new InMemoryKnowledgeBaseRepository();
  const publisher = new KnowledgeBasePublisher({
    repository,
    clock: { now: () => ids.timestamp("2025-01-03T00:00:00.000Z") },
    idGenerator: { next: () => "catalog-v1" },
  });
  const published = await publisher.publish(createDraft());
  assert(published.ok, "fixture publishes before catalog lookup");
  if (!published.ok) return;

  const catalog = new KnowledgeCatalog(repository);
  const domain = await catalog.getDomain(published.value.contentVersion, linuxDomainId);
  assert(domain.ok && domain.value.units.length === 2, "domain view returns every unit in its requested domain");
  assert(domain.ok && domain.value.prerequisiteEdges.length === 1, "domain view returns prerequisite edges between returned units");
  assert(domain.ok && domain.value.contentVersion === published.value.contentVersion, "domain view is pinned to the requested published version");

  const unit = await catalog.getLearningUnit(published.value.contentVersion, systemdId);
  assert(unit.ok && unit.value.objective === "Recover a service" && unit.value.learningContent === "Inspect service state.", "unit view includes objective and content");
  assert(unit.ok && unit.value.prerequisites[0]?.id === performanceId, "unit view includes prerequisite material");
  assert(unit.ok && unit.value.sources[0]?.id === sourceId && unit.value.contentVersion === published.value.contentVersion, "unit view includes sources and its content version");
  const assessedUnit = await catalog.getLearningUnit(published.value.contentVersion, performanceId);
  assert(assessedUnit.ok && assessedUnit.value.questions[0]?.id === questionId, "unit view includes assessment material");

  const ledger = new InMemoryEvaluationLedger();
  const missingVersion = await catalog.getDomain(ids.contentVersion("missing"), linuxDomainId);
  const missingUnit = await catalog.getLearningUnit(published.value.contentVersion, ids.learningUnit("missing"));
  assert(!missingVersion.ok && missingVersion.error.kind === "not-found", "unpublished versions are unavailable");
  assert(!missingUnit.ok && missingUnit.error.kind === "not-found", "missing units are unavailable");
  assert(ledger.count() === 0, "unavailable catalog requests create no learner event");
};

void catalogViewExamples();
