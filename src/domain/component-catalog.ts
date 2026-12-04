import type { GeneralLearningUnit } from "./content.js";
import { ids, type ContentVersionId, type KnowledgeDomainId, type LearningUnitId, type SourceRecordId } from "./identifiers.js";
import type { SourceRecord } from "./source.js";

export const componentTechnologies = [
  "Trino",
  "Kafka",
  "ClickHouse",
  "Doris",
  "Elasticsearch",
  "MySQL",
  "PostgreSQL",
  "Redis",
  "Nebula Graph",
] as const;
export type ComponentTechnology = (typeof componentTechnologies)[number];

export const componentCatalogTopics = [
  ...componentTechnologies,
  "component upgrade and rollback",
  "component monitoring",
] as const;

export const componentChangeCapabilities = [
  "version-upgrade",
  "parameter-change",
  "failure-recovery",
  "rollback",
  "monitoring",
] as const;
export type ComponentChangeCapability = (typeof componentChangeCapabilities)[number];

export interface ComponentTechnologyCoverage {
  readonly technology: ComponentTechnology;
  readonly unitId: LearningUnitId;
  readonly changeCapabilities: readonly ComponentChangeCapability[];
}

export interface ComponentCatalogValidation {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

const componentDomainId = ids.knowledgeDomain("component-layer");
const contentVersion = ids.contentVersion("component-catalog-draft-v1");
const safePractice = ["Use approved non-production data and targets.", "Capture health evidence before changes and retain a rollback plan."];

const unit = (
  id: string,
  topic: string,
  objective: string,
  learningContent: string,
  sourceId: SourceRecordId,
  capabilityTags: readonly string[],
): GeneralLearningUnit => ({
  id: ids.learningUnit(id),
  topic,
  objective,
  learningContent,
  sourceIds: [sourceId],
  contentVersion,
  prerequisiteUnitIds: [],
  questionIds: [],
  scenarioIds: [],
  capabilityTags,
  safetyNotes: safePractice,
  specialization: "general",
  domainIds: [componentDomainId],
});

const source = (id: string, title: string, url: string, supportedUnitIds: readonly LearningUnitId[]): SourceRecord => ({
  id: ids.sourceRecord(id),
  title,
  url: ids.url(url),
  versionOrPublicationDate: "2025-01",
  retrievedAt: "2025-01-15T00:00:00.000Z",
  publisher: "Official project documentation",
  supportedUnitIds,
  supportedProjectIds: [],
  contentVersion,
});

const sourceIds = {
  trino: ids.sourceRecord("trino-docs"),
  kafka: ids.sourceRecord("kafka-docs"),
  clickhouse: ids.sourceRecord("clickhouse-docs"),
  doris: ids.sourceRecord("doris-docs"),
  elasticsearch: ids.sourceRecord("elasticsearch-docs"),
  mysql: ids.sourceRecord("mysql-docs"),
  postgresql: ids.sourceRecord("postgresql-docs"),
  redis: ids.sourceRecord("redis-docs"),
  nebula: ids.sourceRecord("nebula-docs"),
  operations: ids.sourceRecord("component-operations-docs"),
} as const;

export const componentLayerUnits: readonly GeneralLearningUnit[] = [
  unit("trino-operations", "Trino", "Operate Trino coordinators and workers while diagnosing slow queries and resource pressure.", "Study Trino coordinator and worker architecture, query plans, memory and CPU pressure, and evidence-led mitigation of slow queries.", sourceIds.trino, ["architecture", "slow-query-diagnosis", "resource-pressure", "version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"]),
  unit("kafka-operations", "Kafka", "Maintain replica health and diagnose consumer backlog, out-of-sync replicas, and rebalance events.", "Practice replica management, ISR inspection, partition assignment, consumer-lag analysis, out-of-sync replica recovery, and Rebalance-event diagnosis.", sourceIds.kafka, ["replica-management", "isr", "partition-assignment", "consumer-backlog", "out-of-sync-replicas", "rebalance", "version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"]),
  unit("clickhouse-operations", "ClickHouse", "Optimize ClickHouse storage layout and query and write performance while preserving replica consistency.", "Cover partitioning, bucketing, replica consistency, materialized views, and query and write optimization.", sourceIds.clickhouse, ["partitioning", "bucketing", "replica-consistency", "materialized-views", "query-optimization", "write-optimization", "version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"]),
  unit("doris-operations", "Doris", "Optimize Doris table layout and query and write performance while preserving replica consistency.", "Cover partitioning, bucketing, replica consistency, materialized views, and query and write optimization.", sourceIds.doris, ["partitioning", "bucketing", "replica-consistency", "materialized-views", "query-optimization", "write-optimization", "version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"]),
  unit("elasticsearch-operations", "Elasticsearch", "Maintain shard health and diagnose slow queries and Yellow or Red cluster health.", "Cover shard management, segment merging, slow-query analysis, and recovery of Yellow and Red cluster health.", sourceIds.elasticsearch, ["shard-management", "segment-merging", "slow-query-analysis", "yellow-health", "red-health", "version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"]),
  unit("mysql-operations", "MySQL", "Operate MySQL replication, recovery, indexes, and execution plans safely.", "Cover replication, backup and recovery, index design, and execution-plan analysis.", sourceIds.mysql, ["replication", "backup-recovery", "index-design", "execution-plan", "version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"]),
  unit("postgresql-operations", "PostgreSQL", "Operate PostgreSQL replication, recovery, indexes, and execution plans safely.", "Cover replication, backup and recovery, index design, and execution-plan analysis.", sourceIds.postgresql, ["replication", "backup-recovery", "index-design", "execution-plan", "version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"]),
  unit("redis-operations", "Redis", "Operate Redis persistence and clusters while diagnosing hot and large keys.", "Cover persistence, eviction, replication, cluster operation, and diagnosis of hot keys and large keys.", sourceIds.redis, ["persistence", "eviction", "replication", "cluster-operation", "hot-keys", "large-keys", "version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"]),
  unit("nebula-graph-operations", "Nebula Graph", "Operate and expand Nebula Graph while diagnosing query problems.", "Cover Nebula Graph architecture, operational procedures, expansion, and query diagnosis.", sourceIds.nebula, ["architecture", "operations", "expansion", "query-diagnosis", "version-upgrade", "parameter-change", "failure-recovery", "rollback", "monitoring"]),
  unit("component-upgrade-and-rollback", "component upgrade and rollback", "Plan version and parameter changes with verification, failure recovery, and rollback for every represented technology.", "For every represented technology, define an approved target scope, pre-change health baseline, version upgrade, parameter change, failure recovery steps, verification, and a tested rollback path.", sourceIds.operations, ["version-upgrade", "parameter-change", "failure-recovery", "rollback"]),
  unit("component-monitoring", "component monitoring", "Define availability, resource pressure, replication or cluster health, and query or request latency alerts.", "Define monitored signals and alert conditions for availability, resource pressure, replication or cluster health, and query or request latency across every represented component.", sourceIds.operations, ["availability", "resource-pressure", "replication-or-cluster-health", "query-or-request-latency", "monitoring"]),
];

export const componentLayerSources: readonly SourceRecord[] = [
  source("trino-docs", "Trino documentation", "https://trino.io/docs/current/", [ids.learningUnit("trino-operations")]),
  source("kafka-docs", "Apache Kafka documentation", "https://kafka.apache.org/documentation/", [ids.learningUnit("kafka-operations")]),
  source("clickhouse-docs", "ClickHouse documentation", "https://clickhouse.com/docs/", [ids.learningUnit("clickhouse-operations")]),
  source("doris-docs", "Apache Doris documentation", "https://doris.apache.org/docs/", [ids.learningUnit("doris-operations")]),
  source("elasticsearch-docs", "Elasticsearch documentation", "https://www.elastic.co/guide/en/elasticsearch/reference/current/index.html", [ids.learningUnit("elasticsearch-operations")]),
  source("mysql-docs", "MySQL Reference Manual", "https://dev.mysql.com/doc/", [ids.learningUnit("mysql-operations")]),
  source("postgresql-docs", "PostgreSQL documentation", "https://www.postgresql.org/docs/", [ids.learningUnit("postgresql-operations")]),
  source("redis-docs", "Redis documentation", "https://redis.io/docs/latest/", [ids.learningUnit("redis-operations")]),
  source("nebula-docs", "NebulaGraph documentation", "https://docs.nebula-graph.io/", [ids.learningUnit("nebula-graph-operations")]),
  source("component-operations-docs", "Component operations guidance", "https://sre.google/workbook/", [ids.learningUnit("component-upgrade-and-rollback"), ids.learningUnit("component-monitoring")]),
];

export const componentTechnologyCoverage: readonly ComponentTechnologyCoverage[] = componentTechnologies.map((technology) => ({
  technology,
  unitId: componentLayerUnits.find((candidate) => candidate.topic === technology)!.id,
  changeCapabilities: componentChangeCapabilities,
}));

/** Validates the finite component topic catalog and mandatory lifecycle coverage for every technology. */
export const validateComponentLayerCatalog = (
  units: readonly GeneralLearningUnit[] = componentLayerUnits,
  sources: readonly SourceRecord[] = componentLayerSources,
  coverage: readonly ComponentTechnologyCoverage[] = componentTechnologyCoverage,
): ComponentCatalogValidation => {
  const errors: string[] = [];
  for (const topic of componentCatalogTopics) {
    if (units.filter((candidate) => candidate.topic === topic).length !== 1) errors.push(`expected exactly one component unit for ${topic}`);
  }
  for (const candidate of units) {
    if (!candidate.domainIds.includes(componentDomainId)) errors.push(`${candidate.topic} must be in the component-layer domain`);
    if (candidate.sourceIds.length === 0) errors.push(`${candidate.topic} must cite at least one source`);
    for (const citedSourceId of candidate.sourceIds) {
      if (!sources.some((candidateSource) => candidateSource.id === citedSourceId && candidateSource.supportedUnitIds.includes(candidate.id))) {
        errors.push(`${candidate.topic} has no supporting source record`);
      }
    }
  }
  for (const technology of componentTechnologies) {
    const technologyCoverage = coverage.filter((candidate) => candidate.technology === technology);
    if (technologyCoverage.length !== 1) {
      errors.push(`expected exactly one lifecycle coverage entry for ${technology}`);
      continue;
    }
    const entry = technologyCoverage[0]!;
    const technologyUnit = units.find((candidate) => candidate.id === entry.unitId && candidate.topic === technology);
    if (!technologyUnit) errors.push(`${technology} lifecycle coverage must reference its technology unit`);
    for (const capability of componentChangeCapabilities) {
      if (!entry.changeCapabilities.includes(capability) || !technologyUnit?.capabilityTags.includes(capability)) {
        errors.push(`${technology} must cover ${capability}`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
};

export const componentCatalogContentVersion = (): ContentVersionId => contentVersion;
export const componentCatalogDomainId = (): KnowledgeDomainId => componentDomainId;
