import { computeAssessmentFixtures, computeFixtureVersion, computeLearningUnits, computeSourceFixtures } from "./compute-learning-fixtures.js";
import { knowledgeDomainNames, type KnowledgeBaseDraft, type KnowledgeDomain, type PracticeProject, type SourceRecord } from "../domain/index.js";
import { createLinuxOperationsCatalog } from "../domain/linux-catalog.js";
import { createStorageCatalogFixtures } from "../domain/storage-catalog.js";
import { ids, type ContentVersionId, type PracticeProjectId, type SourceRecordId } from "../domain/identifiers.js";

/** Identifiers for the first three source-linked, sandbox-only domain practice projects. */
export const practiceProjectIds = {
  linuxFaultTroubleshooting: ids.practiceProject("project-linux-fault-troubleshooting"),
  storageGovernance: ids.practiceProject("project-hdfs-paimon-alluxio-storage-governance"),
  computeTuning: ids.practiceProject("project-spark-flink-compute-tuning"),
} as const;

const projectSourceIds = {
  linuxFaultTroubleshooting: [
    ids.sourceRecord("linux-source-linux-performance"),
    ids.sourceRecord("linux-source-network-troubleshooting"),
    ids.sourceRecord("linux-source-systemd"),
    ids.sourceRecord("linux-source-selinux"),
    ids.sourceRecord("linux-source-lvm"),
  ],
  storageGovernance: [
    ids.sourceRecord("source-apache-hdfs-architecture"),
    ids.sourceRecord("source-apache-hdfs-commands"),
    ids.sourceRecord("source-apache-paimon-concepts"),
    ids.sourceRecord("source-alluxio-storage-user-guide"),
  ],
  computeTuning: [
    ids.sourceRecord("apache-spark-documentation"),
    ids.sourceRecord("apache-flink-documentation"),
    ids.sourceRecord("spark-flink-kubernetes-operator-documentation"),
  ],
} as const satisfies Record<keyof typeof practiceProjectIds, readonly SourceRecordId[]>;

const sourceIdsFor = (project: keyof typeof practiceProjectIds): readonly SourceRecordId[] => projectSourceIds[project];

/**
 * Creates project definitions that use the same source-linked catalog version as
 * the Linux, storage, and compute learning fixtures.
 */
export const createCorePracticeProjects = (contentVersion: ContentVersionId = computeFixtureVersion): readonly PracticeProject[] => {
  const linux = createLinuxOperationsCatalog(contentVersion);
  const storage = createStorageCatalogFixtures(contentVersion);

  return [
    {
      id: practiceProjectIds.linuxFaultTroubleshooting,
      title: "Linux 故障排查练习",
      referencedUnitIds: linux.units.map((unit) => unit.id),
      referencedQuestionIds: linux.questions.map((question) => question.id),
      referencedScenarioIds: linux.scenarios.map((scenario) => scenario.id),
      referencedSourceIds: sourceIdsFor("linuxFaultTroubleshooting"),
      objective: "根据限定范围的命令证据诊断一项 CPU、内存、磁盘 I/O、网络、systemd 服务、访问控制或容量异常。",
      inputEnvironmentOrSymptom: "一个沙盒或获批的非生产 Linux 主机存在一项合成的资源、网络、服务、访问控制或容量异常，并已声明限定目标。",
      requiredArtifactTypes: ["diagnosis-report", "command-record"],
      verificationCriteria: ["命令证据识别出受影响的资源、端点、服务、访问控制拒绝或容量状况。", "已记录的恢复操作验证了预期的服务行为。"],
      safetyRequirements: ["仅使用沙盒或获批的非生产目标。", "使用范围受限的命令，并在任何获批变更前捕获变更前的值或服务状态。"],
      rollbackRequirements: ["根据捕获的基线还原每一项已变更的值、规则、单元文件、配置文件或服务状态。", "完成项目之前，记录并验证恢复后的服务行为。"],
      contentVersion,
    },
    {
      id: practiceProjectIds.storageGovernance,
      title: "HDFS、Paimon 和 Alluxio 存储治理",
      referencedUnitIds: storage.units.map((unit) => unit.id),
      referencedQuestionIds: storage.questions.map((question) => question.id),
      referencedScenarioIds: [],
      referencedSourceIds: sourceIdsFor("storageGovernance"),
      objective: "使用测量证据修正一项存储健康度、元数据、小文件、Paimon、缓存或容量问题。",
      inputEnvironmentOrSymptom: "一个沙盒或获批的非生产存储命名空间存在合成的数据块健康度、元数据、小文件、Paimon、Alluxio 缓存或容量异常。",
      requiredArtifactTypes: ["diagnosis-report", "change-record", "metric-comparison"],
      verificationCriteria: ["已验证限定目标的数据块健康度或容量。", "已将读写延迟、QPS 或测得的优化收益与捕获的运行基线进行比较。"],
      safetyRequirements: ["在范围受限的变更前捕获快照或运行基线。", "将变更限定在沙盒或获批的非生产命名空间内，避免无关的数据移动。"],
      rollbackRequirements: ["记录每一项配置、元数据、缓存或数据布局变更的回退方法。", "验证失败时恢复捕获的基线或恢复状态。"],
      contentVersion,
    },
    {
      id: practiceProjectIds.computeTuning,
      title: "Spark 和 Flink 计算调优",
      referencedUnitIds: computeLearningUnits.map((unit) => unit.id),
      referencedQuestionIds: computeAssessmentFixtures.map((question) => question.id),
      referencedScenarioIds: computeLearningUnits.flatMap((unit) => unit.scenarioIds),
      referencedSourceIds: sourceIdsFor("computeTuning"),
      objective: "根据限定工作负载的证据解决一项资源、Shuffle、数据倾斜、检查点、状态、背压、延迟或调度问题。",
      inputEnvironmentOrSymptom: "一个测试数据集或沙盒工作负载出现合成的资源、Shuffle、倾斜、检查点、状态、背压、延迟或调度异常。",
      requiredArtifactTypes: ["diagnosis-report", "configuration-record", "metric-comparison"],
      verificationCriteria: ["已针对限定工作负载验证作业成功率、时长、资源利用率或排队时间。", "当调优练习变更 Flink 流式工作负载时，保留恰好一次结果的证据。"],
      safetyRequirements: ["仅使用测试数据集或沙盒，并设置明确的资源上限。", "将作业和调度变更限定在声明的非生产范围内。"],
      rollbackRequirements: ["将已记录的配置恢复为捕获的值。", "验证后停止测试作业，并移除合成记录或测试资源。"],
      contentVersion,
    },
  ];
};

/** Adds reciprocal source-to-project links required by source-linked project fixtures. */
export const withProjectSourceAssociations = (
  sources: readonly SourceRecord[],
  projects: readonly PracticeProject[],
): readonly SourceRecord[] => sources.map((source) => ({
  ...source,
  supportedProjectIds: projects
    .filter((project) => project.referencedSourceIds.includes(source.id))
    .map((project) => project.id),
}));

/** A publishable draft for validating the three project definitions and all their associations. */
export const createCorePracticeProjectDraft = (contentVersion: ContentVersionId = computeFixtureVersion): KnowledgeBaseDraft => {
  const linux = createLinuxOperationsCatalog(contentVersion);
  const storage = createStorageCatalogFixtures(contentVersion);
  const projects = createCorePracticeProjects(contentVersion);
  const units = [...linux.units, ...storage.units, ...computeLearningUnits];
  const domains: readonly KnowledgeDomain[] = knowledgeDomainNames.map((name) => ({
    id: ids.knowledgeDomain(name),
    name,
    description: `${name} 实践项目示例领域`,
    unitIds: units.filter((unit) => unit.domainIds.includes(ids.knowledgeDomain(name))).map((unit) => unit.id),
  }));

  return {
    id: ids.knowledgeBase("core-practice-projects"),
    contentVersion,
    domains,
    units,
    prerequisiteEdges: units.flatMap((unit) => unit.prerequisiteUnitIds.map((fromUnitId) => ({ fromUnitId, toUnitId: unit.id }))),
    sources: withProjectSourceAssociations([...linux.sources, ...storage.sources, ...computeSourceFixtures], projects),
    questions: [...linux.questions, ...storage.questions, ...computeAssessmentFixtures],
    scenarioIds: [...linux.scenarioIds, ...computeLearningUnits.flatMap((unit) => unit.scenarioIds)],
    projects,
  };
};
