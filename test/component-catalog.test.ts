import {
  componentCatalogTopics,
  componentLayerSources,
  componentLayerUnits,
  componentTechnologies,
  componentTechnologyCoverage,
  type ComponentTechnology,
  validateComponentLayerCatalog,
} from "../src/domain/index.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const requiredSignals: Readonly<Record<ComponentTechnology, readonly string[]>> = {
  Trino: ["architecture", "slow-query-diagnosis", "resource-pressure"],
  Kafka: ["replica-management", "isr", "partition-assignment", "consumer-backlog", "out-of-sync-replicas", "rebalance"],
  ClickHouse: ["partitioning", "bucketing", "replica-consistency", "materialized-views", "query-optimization", "write-optimization"],
  Doris: ["partitioning", "bucketing", "replica-consistency", "materialized-views", "query-optimization", "write-optimization"],
  Elasticsearch: ["shard-management", "segment-merging", "slow-query-analysis", "yellow-health", "red-health"],
  MySQL: ["replication", "backup-recovery", "index-design", "execution-plan"],
  PostgreSQL: ["replication", "backup-recovery", "index-design", "execution-plan"],
  Redis: ["persistence", "eviction", "replication", "cluster-operation", "hot-keys", "large-keys"],
  "Nebula Graph": ["architecture", "operations", "expansion", "query-diagnosis"],
};

export const componentCatalogExamples = (): void => {
  const validation = validateComponentLayerCatalog();
  assert(validation.valid, `component catalog must be valid: ${validation.errors.join("; ")}`);

  assert(componentLayerUnits.length === componentCatalogTopics.length, "component catalog contains only the required finite topic set");
  for (const topic of componentCatalogTopics) {
    assert(componentLayerUnits.filter((unit) => unit.topic === topic).length === 1, `component catalog retains exactly one ${topic} unit`);
  }

  for (const technology of componentTechnologies) {
    const technologyUnit = componentLayerUnits.find((unit) => unit.topic === technology);
    if (!technologyUnit) throw new Error(`${technology} has no retained unit`);
    for (const signal of requiredSignals[technology]) {
      assert(technologyUnit.capabilityTags.includes(signal), `${technology} covers ${signal}`);
    }
    assert(technologyUnit.sourceIds.every((sourceId) => componentLayerSources.some((source) => source.id === sourceId && source.supportedUnitIds.includes(technologyUnit.id))), `${technology} unit has a reciprocal source link`);

    const lifecycle = componentTechnologyCoverage.find((entry) => entry.technology === technology);
    if (!lifecycle) throw new Error(`${technology} has no lifecycle coverage`);
    for (const capability of ["version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"] as const) {
      assert(lifecycle.changeCapabilities.includes(capability), `${technology} relation covers ${capability}`);
      assert(technologyUnit.capabilityTags.includes(capability), `${technology} content covers ${capability}`);
    }
  }

  const monitoring = componentLayerUnits.find((unit) => unit.topic === "component monitoring");
  if (!monitoring) throw new Error("component monitoring unit is required");
  for (const signal of ["availability", "resource-pressure", "replication-or-cluster-health", "query-or-request-latency"]) {
    assert(monitoring.capabilityTags.includes(signal), `component monitoring defines ${signal} alerts`);
  }
};

componentCatalogExamples();
