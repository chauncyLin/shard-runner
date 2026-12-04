import { createLinuxOperationsCatalog } from "../src/domain/linux-catalog.js";
import { createStorageCatalogFixtures } from "../src/domain/storage-catalog.js";
import { componentLayerUnits } from "../src/domain/component-catalog.js";
import { computeLearningUnits } from "../src/catalog/compute-learning-fixtures.js";
import { stabilityLearningUnits } from "../src/catalog/stability-learning-fixtures.js";
import { aiCapabilityLearningUnits } from "../src/catalog/ai-capability-learning-fixtures.js";
import { createCorePracticeProjects } from "../src/catalog/practice-project-fixtures.js";
import { advancedPracticeProjects } from "../src/catalog/advanced-practice-project-fixtures.js";
import { ids } from "../src/domain/identifiers.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };
const version = ids.contentVersion("catalog-contract-v1");
const hasTopics = (topics: readonly string[], required: readonly string[]): boolean => required.every((topic) => topics.some((value) => value.toLocaleLowerCase().includes(topic.toLocaleLowerCase())));

/** Validates: Requirements 1.1, 2.1, 3.1, 3.2, 4.1, 4.2, 5.1, 5.2, 8.1, 9.1 */
(() => {
  const linux = createLinuxOperationsCatalog(version);
  const storage = createStorageCatalogFixtures(version);
  assert(linux.units.length === 13, "the synthetic Linux catalog retains the exact 13 required units");
  assert(hasTopics(storage.units.map((unit) => unit.topic), ["HDFS", "NameNode", "Balancer", "DiskBalancer", "Paimon", "Alluxio"]), "the storage catalog retains required synthetic storage coverage");
  assert(hasTopics(computeLearningUnits.map((unit) => unit.topic), ["Spark", "Flink", "Kyuubi", "Celeborn", "Alluxio", "Hive Metastore"]), "the compute catalog retains required synthetic compute coverage");
  assert(hasTopics(componentLayerUnits.map((unit) => unit.topic), ["Trino", "Kafka", "ClickHouse", "Doris", "Elasticsearch", "MySQL", "PostgreSQL", "Redis", "Nebula"]), "the component catalog retains the named component coverage");
  assert(hasTopics(stabilityLearningUnits.map((unit) => unit.topic), ["ELK", "Prometheus", "Grafana", "Zabbix", "alerting", "fault localization"]), "the stability catalog retains its exact named coverage");
  assert(hasTopics(aiCapabilityLearningUnits.map((unit) => unit.topic), ["requirement", "code review", "testing", "documentation", "architecture", "security", "technical-debt"]), "the AI catalog retains its exact named coverage");
  const titles = [...createCorePracticeProjects(version), ...advancedPracticeProjects].map((project) => project.title);
  assert(titles.length === 6 && hasTopics(titles, ["Linux fault-troubleshooting", "HDFS, Paimon, and Alluxio", "Spark and Flink", "Component fault", "Observability", "AI-assisted"]), "the complete practice-project catalog has all six required open-source projects");
})();
