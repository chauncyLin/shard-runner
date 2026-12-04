import {
  stabilityAssessmentFixtures,
  stabilityDomainId,
  stabilityFixtureVersion,
  stabilityLearningDomain,
  stabilityLearningUnits,
  stabilitySourceFixtures,
  stabilityTopics,
  stabilityUnitIds,
} from "../src/catalog/stability-learning-fixtures.js";
import { KnowledgeBasePublisher, knowledgeDomainNames, type KnowledgeBaseDraft } from "../src/domain/index.js";
import { ids } from "../src/domain/identifiers.js";
import { InMemoryKnowledgeBaseRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const draft: KnowledgeBaseDraft = {
  id: ids.knowledgeBase("stability-fixtures"),
  contentVersion: stabilityFixtureVersion,
  domains: knowledgeDomainNames.map((name) => name === "stability-assurance" ? stabilityLearningDomain : {
    id: ids.knowledgeDomain(name), name, description: `${name} fixture domain`, unitIds: [],
  }),
  units: stabilityLearningUnits,
  prerequisiteEdges: [
    { fromUnitId: stabilityUnitIds.prometheus, toUnitId: stabilityUnitIds.grafana },
    { fromUnitId: stabilityUnitIds.prometheus, toUnitId: stabilityUnitIds.alerting },
    { fromUnitId: stabilityUnitIds.elk, toUnitId: stabilityUnitIds.faultLocalization },
    { fromUnitId: stabilityUnitIds.prometheus, toUnitId: stabilityUnitIds.faultLocalization },
    { fromUnitId: stabilityUnitIds.alerting, toUnitId: stabilityUnitIds.faultLocalization },
  ],
  sources: stabilitySourceFixtures,
  questions: stabilityAssessmentFixtures,
  scenarioIds: stabilityLearningUnits.flatMap((unit) => unit.scenarioIds),
  projects: [],
};

/** Validates: Requirements 5.1, 5.3, 5.4, 5.5, 5.6, 5.7 */
export const stabilityLearningCatalogExamples = async (): Promise<void> => {
  assert(stabilityLearningDomain.id === stabilityDomainId, "stability fixtures classify every unit in the stability-assurance domain");
  assert(stabilityLearningUnits.length === stabilityTopics.length, "stability catalog contains exactly the required finite topic set");
  for (const topic of stabilityTopics) {
    assert(stabilityLearningUnits.filter((unit) => unit.topic === topic).length === 1, `stability catalog retains exactly one ${topic} unit`);
  }

  const questionUnitIds = new Set(stabilityAssessmentFixtures.map((question) => question.unitId));
  assert(stabilityLearningUnits.every((unit) => questionUnitIds.has(unit.id) && unit.scenarioIds.length > 0), "each stability unit has assessment fixtures");
  assert(stabilityLearningUnits.every((unit) => unit.sourceIds.length > 0 && unit.sourceIds.every((sourceId) => stabilitySourceFixtures.some((source) => source.id === sourceId && source.supportedUnitIds.includes(unit.id)))), "every stability unit has reciprocal supporting source links");

  const elk = stabilityLearningUnits.find((unit) => unit.id === stabilityUnitIds.elk);
  assert(!!elk && elk.capabilityTags.includes("log-collection") && elk.capabilityTags.includes("search") && elk.capabilityTags.includes("correlation") && elk.capabilityTags.includes("operational-troubleshooting"), "ELK covers collection, search, correlation, and troubleshooting");

  for (const unitId of [stabilityUnitIds.prometheus, stabilityUnitIds.grafana, stabilityUnitIds.zabbix]) {
    const unit = stabilityLearningUnits.find((candidate) => candidate.id === unitId);
    assert(!!unit && unit.capabilityTags.includes("metric-interpretation"), `${unitId} covers monitored metric interpretation`);
  }

  const alerting = stabilityLearningUnits.find((unit) => unit.id === stabilityUnitIds.alerting);
  for (const tag of ["baseline-alert-rule", "routing", "notification-delivery", "alert-lifecycle", "stable-operation-verification"]) {
    assert(!!alerting && alerting.capabilityTags.includes(tag), `alerting covers ${tag}`);
  }

  const faultLocalization = stabilityLearningUnits.find((unit) => unit.id === stabilityUnitIds.faultLocalization);
  assert(faultLocalization?.specialization === "fault-localization", "fault localization uses the fault-localization specialization");
  if (faultLocalization?.specialization === "fault-localization") {
    const allowedEvidence = new Set(["metric", "log", "trace", "alert", "configuration-record", "operating-system-event"]);
    assert(faultLocalization.evidenceTypes.length >= 1 && faultLocalization.evidenceTypes.length <= 5, "fault localization names one through five evidence types");
    assert(faultLocalization.evidenceTypes.every((type) => allowedEvidence.has(type)), "fault localization evidence types are all permitted categories");
    assert(faultLocalization.capabilityTags.includes("stable-operation-verification"), "fault localization requires stable-operation verification");
  } else {
    throw new Error("fault localization unit is required");
  }

  const publisher = new KnowledgeBasePublisher({
    repository: new InMemoryKnowledgeBaseRepository(),
    clock: { now: () => ids.timestamp("2025-02-21T00:00:00.000Z") },
    idGenerator: { next: () => "stability-catalog-v1" },
  });
  const published = await publisher.publish(draft);
  assert(published.ok, "stability fixtures validate and publish");
};

void stabilityLearningCatalogExamples();
