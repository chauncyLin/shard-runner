import { createStorageCatalogFixtures, ids, storageLearningUnitIds } from "../src/domain/index.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

export const storageCatalogExamples = (): void => {
  const fixtures = createStorageCatalogFixtures(ids.contentVersion("storage-fixture-v1"));
  const unitById = new Map(fixtures.units.map((unit) => [unit.id, unit]));
  const topics = fixtures.units.map((unit) => unit.topic).join(" ");
  const content = fixtures.units.map((unit) => `${unit.objective} ${unit.learningContent}`).join(" ");

  assert(fixtures.units.length === 8, "storage fixture provides a focused unit for each required capability group");
  assert(/HDFS read\/write paths/.test(topics) && /replica placement/.test(fixtures.units[0]!.objective), "HDFS paths, replica placement, and health diagnosis are covered");
  assert(/timeout, missing replica, and corrupt-block evidence/.test(content), "HDFS timeout, missing-replica, and corrupt-block conditions are covered");
  assert(/fsimage/.test(content) && /editlog/.test(content) && /Checkpoint/.test(content), "NameNode metadata governance is covered");
  assert(/Balancer/.test(topics) && /DiskBalancer/.test(topics), "data and disk balancing are covered");
  assert(/merge, archive, or compaction/.test(content), "small-file merge, archive, and compaction are covered");
  assert(/bucket/.test(content) && /primary key/.test(content) && /merge strategy/.test(content) && /snapshot expiration/.test(content), "Paimon storage configuration and diagnosis are covered");
  assert(/expansion/.test(topics) && /rack-aware/.test(content) && /replica policy/.test(content), "HDFS expansion and rack awareness are covered");
  assert(/Alluxio cache/.test(topics) && /cache-hit/.test(content) && /short-circuit reads/.test(content) && /UFS mapping/.test(content), "Alluxio cache, short-circuit, UFS, and hot-data coverage is present");
  assert(/capacity, inode usage, under-replicated or corrupt blocks, read and write QPS, and read and write latency/.test(content), "all required storage monitoring conditions are covered");

  const alluxio = unitById.get(storageLearningUnitIds.alluxioId);
  assert(alluxio?.specialization === "alluxio" && alluxio.alluxioClassification === "storage", "Alluxio unit has a permitted storage classification");
  assert(alluxio?.domainIds.length === 1, "Alluxio storage unit is linked to the storage domain");

  assert(fixtures.questions.length === fixtures.units.length, "every storage unit has an assessment fixture");
  for (const unit of fixtures.units) {
    assert(unit.sourceIds.length > 0, `unit ${unit.id} has source links`);
    assert(unit.questionIds.length > 0, `unit ${unit.id} has an assessment fixture`);
    for (const sourceId of unit.sourceIds) {
      const source = fixtures.sources.find((candidate) => candidate.id === sourceId);
      assert(source !== undefined && source.supportedUnitIds.includes(unit.id), `source ${sourceId} supports unit ${unit.id}`);
      assert(source?.title.trim().length !== 0 && source?.url.length !== 0 && source?.versionOrPublicationDate.length !== 0 && source?.retrievedAt.length !== 0, "source record has required traceability fields");
    }
  }

  const comparison = fixtures.smallFileMitigationBaseline;
  assert(comparison.before.metricName === comparison.after.metricName, "baseline comparison retains the same measured metric");
  assert(comparison.before.value === 120000 && comparison.after.value === 12000, "baseline comparison retains pre- and post-mitigation observations");
  assert(comparison.before.scope.length > 0 && comparison.after.scope.length > 0, "baseline comparison retains scope");
  assert(comparison.before.unit.length > 0 && comparison.after.unit.length > 0, "baseline comparison retains units");
  assert(comparison.before.timeWindow.start < comparison.before.timeWindow.end && comparison.after.timeWindow.start < comparison.after.timeWindow.end, "baseline comparison retains valid time windows");
};

storageCatalogExamples();
