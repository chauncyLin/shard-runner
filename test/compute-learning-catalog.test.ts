import { computeAssessmentFixtures, computeDomainId, computeLearningDomain, computeLearningUnits, computeSourceFixtures, computeUnitIds, computeFixtureVersion, sparkOptimizationBaselineComparison } from "../src/catalog/compute-learning-fixtures.js";
import { KnowledgeBasePublisher, knowledgeDomainNames, type KnowledgeBaseDraft } from "../src/domain/index.js";
import { ids } from "../src/domain/identifiers.js";
import { InMemoryKnowledgeBaseRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const allTags = new Set(computeLearningUnits.flatMap((unit) => unit.capabilityTags));
const questionUnitIds = new Set(computeAssessmentFixtures.map((question) => question.unitId));
const scenarioUnitIds = new Set(computeLearningUnits.filter((unit) => unit.scenarioIds.length > 0).map((unit) => unit.id));

const draft: KnowledgeBaseDraft = {
  id: ids.knowledgeBase("compute-fixtures"),
  contentVersion: computeFixtureVersion,
  domains: knowledgeDomainNames.map((name) => name === "compute-layer" ? computeLearningDomain : {
    id: ids.knowledgeDomain(name), name, description: `${name} fixture domain`, unitIds: [],
  }),
  units: computeLearningUnits,
  prerequisiteEdges: [
    { fromUnitId: computeUnitIds.sparkDiagnostics, toUnitId: computeUnitIds.sparkOptimization },
    { fromUnitId: computeUnitIds.flinkStateAndLatency, toUnitId: computeUnitIds.flinkExactlyOnce },
    { fromUnitId: computeUnitIds.sparkDiagnostics, toUnitId: computeUnitIds.kyuubi },
    { fromUnitId: computeUnitIds.sparkDiagnostics, toUnitId: computeUnitIds.celeborn },
    { fromUnitId: computeUnitIds.sparkDiagnostics, toUnitId: computeUnitIds.alluxio },
    { fromUnitId: computeUnitIds.sparkDiagnostics, toUnitId: computeUnitIds.operator },
    { fromUnitId: computeUnitIds.flinkStateAndLatency, toUnitId: computeUnitIds.operator },
    { fromUnitId: computeUnitIds.sparkDiagnostics, toUnitId: computeUnitIds.monitoring },
    { fromUnitId: computeUnitIds.flinkStateAndLatency, toUnitId: computeUnitIds.monitoring },
  ],
  sources: computeSourceFixtures,
  questions: computeAssessmentFixtures,
  scenarioIds: computeLearningUnits.flatMap((unit) => unit.scenarioIds),
  projects: [],
};

export const computeLearningCatalogExamples = async (): Promise<void> => {
  assert(computeLearningDomain.id === computeDomainId, "compute fixtures classify every unit in the compute-layer domain");
  assert(computeLearningUnits.length >= 10, "compute catalog retains the required collective technology coverage");
  for (const requiredTag of ["Spark", "memory-model", "Shuffle", "execution-plan", "OOM", "data-skew", "Shuffle-failure", "AQE", "dynamic-partitioning", "broadcast-join", "Flink", "Checkpoint", "State-Backend", "backpressure", "state-growth", "latency", "exactly-once", "watermark", "Kyuubi", "Celeborn", "Alluxio", "Kubernetes", "job-success-rate", "run-duration", "resource-utilization", "queue-time", "Hive-Metastore", "inconsistency-diagnosis"]) {
    assert(allTags.has(requiredTag), `compute catalog contains ${requiredTag} coverage`);
  }

  const alluxio = computeLearningUnits.find((unit) => unit.id === computeUnitIds.alluxio);
  assert(alluxio?.specialization === "alluxio" && alluxio.alluxioClassification === "compute", "Alluxio compute behavior uses the permitted compute classification");
  assert(computeLearningUnits.every((unit) => unit.sourceIds.length > 0 && unit.sourceIds.every((sourceId) => computeSourceFixtures.some((source) => source.id === sourceId && source.supportedUnitIds.includes(unit.id)))), "every compute unit has a supporting source association");
  assert(computeLearningUnits.every((unit) => questionUnitIds.has(unit.id) && scenarioUnitIds.has(unit.id)), "each compute unit has an assessment question and scenario fixture");

  const baseline = sparkOptimizationBaselineComparison;
  assert(baseline.before.metricName === "job-duration" && baseline.after.metricName === "job-duration", "Spark optimization retains comparable baseline metrics");
  assert(baseline.before.value === 900 && baseline.after.value === 720 && baseline.before.unit === baseline.after.unit, "Spark baseline comparison preserves before and after values and units");
  assert(baseline.before.scope === baseline.after.scope && baseline.before.timeWindow.start < baseline.before.timeWindow.end && baseline.after.timeWindow.start < baseline.after.timeWindow.end, "Spark baseline comparison retains scope and valid observation windows");

  const publisher = new KnowledgeBasePublisher({
    repository: new InMemoryKnowledgeBaseRepository(),
    clock: { now: () => ids.timestamp("2025-02-21T00:00:00.000Z") },
    idGenerator: { next: () => "compute-catalog-v1" },
  });
  const published = await publisher.publish(draft);
  assert(published.ok, "compute fixtures validate and publish");
};

void computeLearningCatalogExamples();
