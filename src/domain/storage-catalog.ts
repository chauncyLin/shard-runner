import type { BaselineComparison } from "./baseline.js";
import type { AlluxioLearningUnit, GeneralLearningUnit, LearningUnit } from "./content.js";
import { ids, type ContentVersionId, type KnowledgeDomainId, type LearningUnitId, type SourceRecordId } from "./identifiers.js";
import type { Question } from "./question.js";
import type { SourceRecord } from "./source.js";

/**
 * Source-linked storage-layer content used by the published knowledge-base catalog.
 * All exercises are restricted to a sandbox or approved non-production environment.
 */
export interface StorageCatalogFixtures {
  readonly units: readonly LearningUnit[];
  readonly sources: readonly SourceRecord[];
  readonly questions: readonly Question[];
  readonly smallFileMitigationBaseline: BaselineComparison;
}

const storageDomainId = ids.knowledgeDomain("storage-layer");
const hdfsPathsId = ids.learningUnit("storage-hdfs-data-paths");
const nameNodeId = ids.learningUnit("storage-namenode-metadata-governance");
const balancingId = ids.learningUnit("storage-hdfs-balancing");
const smallFilesId = ids.learningUnit("storage-small-file-mitigation");
const paimonId = ids.learningUnit("storage-paimon-table-design");
const expansionId = ids.learningUnit("storage-hdfs-expansion-rack-awareness");
const alluxioId = ids.learningUnit("storage-alluxio-cache-and-ufs");
const monitoringId = ids.learningUnit("storage-monitoring-and-alerts");

const hdfsSourceId = ids.sourceRecord("source-apache-hdfs-architecture");
const hdfsAdminSourceId = ids.sourceRecord("source-apache-hdfs-commands");
const paimonSourceId = ids.sourceRecord("source-apache-paimon-concepts");
const alluxioSourceId = ids.sourceRecord("source-alluxio-storage-user-guide");

const unitsWithSource = new Map<SourceRecordId, readonly LearningUnitId[]>([
  [hdfsSourceId, [hdfsPathsId, nameNodeId, balancingId, smallFilesId, expansionId, monitoringId]],
  [hdfsAdminSourceId, [hdfsPathsId, nameNodeId, balancingId, smallFilesId, expansionId, monitoringId]],
  [paimonSourceId, [paimonId]],
  [alluxioSourceId, [alluxioId]],
]);

const feedback = (nextLearningAction: string) => ({
  correct: "正确。所选控制措施能够处理所述存储状况。",
  incorrect: "请重新检查存储证据和已记录的恢复路径。",
  incomplete: "提交评估前请选择一个答案。", 
  nextLearningAction,
});

const question = (id: string, unitId: LearningUnitId, prompt: string, options: readonly string[], correctOptionId: string, contentVersion: ContentVersionId): Question => ({
  id: ids.question(id),
  unitId,
  kind: "multiple-choice",
  prompt,
  options: options.map((text, index) => ({ id: String.fromCharCode(97 + index), text })),
  answerRule: { kind: "multiple-choice", correctOptionIds: [correctOptionId], selectionMode: "exact-set" },
  feedback: feedback("复习本单元流程，并重新执行沙箱证据检查。"),
  contentVersion,
});

const generalUnit = (
  id: LearningUnitId,
  topic: string,
  objective: string,
  learningContent: string,
  sourceIds: readonly SourceRecordId[],
  questionId: string,
  contentVersion: ContentVersionId,
  prerequisites: readonly LearningUnitId[] = [],
): GeneralLearningUnit => ({
  id,
  topic,
  objective,
  learningContent,
  sourceIds,
  contentVersion,
  prerequisiteUnitIds: prerequisites,
  questionIds: [ids.question(questionId)],
  scenarioIds: [],
  capabilityTags: ["storage-layer", "sandbox-only"],
  safetyNotes: ["使用沙箱或获批的非生产集群。", "变更前采集基线并定义回滚路径。"],
  specialization: "general",
  domainIds: [storageDomainId],
});

/** Creates a version-compatible storage catalog fixture set. */
export const createStorageCatalogFixtures = (contentVersion: ContentVersionId): StorageCatalogFixtures => {
  const units: readonly LearningUnit[] = [
    generalUnit(
      hdfsPathsId,
      "HDFS 读写路径与副本健康状况",
      "跟踪 HDFS 读写过程，验证副本放置，并诊断读写超时、缺失副本和损坏块状况。",
      "跟踪客户端、NameNode 和 DataNode 的读写路径。检查块位置和副本放置，然后在恢复前使用有范围限制的诊断命令区分超时、缺失副本和损坏块证据。",
      [hdfsSourceId, hdfsAdminSourceId],
      "storage-hdfs-paths-question",
      contentVersion,
    ),
    generalUnit(
      nameNodeId,
      "NameNode 元数据治理",
      "安全检查 fsimage、editlog、Checkpoint 和元数据治理状态。",
      "说明 fsimage、editlog 和 Checkpoint 的用途及恢复影响。执行任何获批维护操作前，请验证检查点新鲜度并保留可逆的元数据治理记录。",
      [hdfsSourceId, hdfsAdminSourceId],
      "storage-namenode-question",
      contentVersion,
      [hdfsPathsId],
    ),
    generalUnit(
      balancingId,
      "HDFS Balancer 与 DiskBalancer",
      "诊断 HDFS 数据不均衡和 DataNode 磁盘不均衡，然后选择适当且范围受限的均衡校正措施。",
      "比较节点级利用率与各卷利用率。对数据分布不均衡使用 Balancer，对单个 DataNode 内磁盘不均衡使用 DiskBalancer；监控数据移动，若超过获批安全阈值则停止或回滚。",
      [hdfsSourceId, hdfsAdminSourceId],
      "storage-balancing-question",
      contentVersion,
      [hdfsPathsId],
    ),
    generalUnit(
      smallFilesId,
      "HDFS 小文件缓解",
      "通过合并、归档或压缩减少小文件压力，并根据变更前基线证明测量结果。",
      "在进行范围受限的合并、归档或压缩练习前，采集 NameNode 元数据负载和文件数量基线。保留两次观测结果，验证目标数据可读性，并记录撤销或恢复步骤。",
      [hdfsSourceId, hdfsAdminSourceId],
      "storage-small-文件-question",
      contentVersion,
      [hdfsPathsId, nameNodeId],
    ),
    generalUnit(
      paimonId,
      "Paimon 表存储设计",
      "选择 Paimon 分桶、主键、合并策略和快照过期设置，同时诊断写放大和慢查询。",
      "将分桶数量和主键与工作负载特征关联起来。使用合成工作负载比较合并策略和快照过期设置，然后根据测量证据诊断写放大或查询回退。",
      [paimonSourceId],
      "storage-paimon-question",
      contentVersion,
      [smallFilesId],
    ),
    generalUnit(
      expansionId,
      "HDFS 扩容与机架感知放置",
      "规划 HDFS 集群扩容，包括选择副本策略和验证机架感知副本放置。",
      "记录当前容量和机架拓扑，仅添加获批的测试节点，依据机架感知验证副本策略，并为扩容练习保留回滚计划。",
      [hdfsSourceId, hdfsAdminSourceId],
      "storage-expansion-question",
      contentVersion,
      [hdfsPathsId],
    ),
    {
      id: alluxioId,
      topic: "Alluxio 缓存、短路读取和 UFS 映射",
      objective: "分析存储工作负载中的缓存命中行为、短路读取、UFS 映射和热数据管理。",
      learningContent: "测量合成热数据的缓存命中率和读取延迟，验证 UFS 映射，并说明短路读取的适用条件。将缓存变更限定在指定的非生产范围内，并保留驱逐回滚计划。",
      sourceIds: [alluxioSourceId],
      contentVersion,
      prerequisiteUnitIds: [hdfsPathsId],
      questionIds: [ids.question("storage-alluxio-question")],
      scenarioIds: [],
      capabilityTags: ["storage-layer", "cache-analysis", "sandbox-only"],
      safetyNotes: ["使用沙箱或获批的非生产集群。", "练习结束后还原缓存配置。"],
      specialization: "alluxio",
      domainIds: [storageDomainId],
      alluxioClassification: "storage",
    } satisfies AlluxioLearningUnit,
    generalUnit(
      monitoringId,
      "存储监控与告警条件",
      "为存储容量、inode 使用量、数据块健康度、读写 QPS 和读写延迟定义并验证告警。",
      "为容量、inode 使用量、副本不足或损坏的数据块、读写 QPS 和读写延迟创建合成监控条件。在不通知生产环境接收者的前提下验证告警证据和通知行为。",
      [hdfsSourceId, hdfsAdminSourceId],
      "storage-monitoring-question",
      contentVersion,
      [hdfsPathsId],
    ),
  ];

  const sources: readonly SourceRecord[] = [
    { id: hdfsSourceId, title: "Apache Hadoop HDFS 架构", url: ids.url("https://hadoop.apache.org/docs/current/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html"), versionOrPublicationDate: "Hadoop 当前文档", retrievedAt: "2025-02-01T00:00:00.000Z", publisher: "Apache 软件基金会", supportedUnitIds: unitsWithSource.get(hdfsSourceId)!, supportedProjectIds: [], contentVersion },
    { id: hdfsAdminSourceId, title: "Apache Hadoop HDFS 命令指南", url: ids.url("https://hadoop.apache.org/docs/current/hadoop-project-dist/hadoop-hdfs/HDFSCommands.html"), versionOrPublicationDate: "Hadoop 当前文档", retrievedAt: "2025-02-01T00:00:00.000Z", publisher: "Apache 软件基金会", supportedUnitIds: unitsWithSource.get(hdfsAdminSourceId)!, supportedProjectIds: [], contentVersion },
    { id: paimonSourceId, title: "Apache Paimon 概念", url: ids.url("https://paimon.apache.org/docs/master/concepts/overview/"), versionOrPublicationDate: "Paimon 主分支文档", retrievedAt: "2025-02-01T00:00:00.000Z", publisher: "Apache 软件基金会", supportedUnitIds: unitsWithSource.get(paimonSourceId)!, supportedProjectIds: [], contentVersion },
    { id: alluxioSourceId, title: "Alluxio 存储用户指南", url: ids.url("https://docs.alluxio.io/ee-ai-en/ai-3.6/data-access/"), versionOrPublicationDate: "Alluxio 文档", retrievedAt: "2025-02-01T00:00:00.000Z", publisher: "Alluxio", supportedUnitIds: unitsWithSource.get(alluxioSourceId)!, supportedProjectIds: [], contentVersion },
  ];

  const questions: readonly Question[] = [
    question("storage-hdfs-paths-question", hdfsPathsId, "哪项证据可以直接识别损坏的 HDFS 数据块？", ["该数据块 ID 对应的损坏数据块报告", "较高的缓存命中率", "已完成的检查点", "机架标签"], "a", contentVersion),
    question("storage-namenode-question", nameNodeId, "哪个 NameNode 产物记录最新镜像之后的命名空间编辑？", ["editlog", "fsimage", "DataNode 卷映射", "Balancer 计划"], "a", contentVersion),
    question("storage-balancing-question", balancingId, "哪个工具用于处理单个 DataNode 内部磁盘使用不均的问题？", ["DiskBalancer", "Balancer", "fsck", "快照过期"], "a", contentVersion),
    question("storage-small-文件-question", smallFilesId, "要证明小文件治理的收益，必须保留什么？", ["变更前后的运行基线", "仅最终文件数量", "生产命令记录", "无范围限制的重跑"], "a", contentVersion),
    question("storage-paimon-question", paimonId, "哪项 Paimon 设置限制历史表快照的保留？", ["Snapshot expiration", "机架感知", "DataNode 心跳", "数据块放置"], "a", contentVersion),
    question("storage-expansion-question", expansionId, "添加 HDFS 测试节点后应验证什么？", ["机架感知的副本放置", "仅客户端 JVM 堆", "浏览器缓存状态", "Paimon 主键"], "a", contentVersion),
    question("storage-alluxio-question", alluxioId, "哪个指标表明读取由 Alluxio 缓存提供的频率？", ["缓存命中率", "编辑日志长度", "Inode 配额", "检查点间隔"], "a", contentVersion),
    question("storage-monitoring-question", monitoringId, "此存储课程要求哪项监控条件？", ["读写延迟", "仅应用版本", "仅集群主机名", "仅来源获取日期"], "a", contentVersion),
  ];

  return { units, sources, questions, smallFileMitigationBaseline: storageSmallFileMitigationBaseline };
};

/** Before/after observations that a small-file mitigation assessment must preserve. */
export const storageSmallFileMitigationBaseline: BaselineComparison = {
  before: {
    metricName: "小文件数量",
    scope: "沙盒分析命名空间",
    timeWindow: { start: "2025-01-15T09:00:00.000Z", end: "2025-01-15T10:00:00.000Z" },
    value: 120000,
    unit: "文件",
    captureMethod: "指定测试路径上的 HDFS 命名空间清单",
    evidence: { kind: "source", sourceId: hdfsAdminSourceId },
  },
  after: {
    metricName: "小文件数量",
    scope: "沙盒分析命名空间",
    timeWindow: { start: "2025-01-15T11:00:00.000Z", end: "2025-01-15T12:00:00.000Z" },
    value: 12000,
    unit: "文件",
    captureMethod: "指定测试路径上的 HDFS 命名空间清单 after compaction",
    evidence: { kind: "source", sourceId: hdfsAdminSourceId },
  },
};

export const storageLearningUnitIds = {
  hdfsPathsId,
  nameNodeId,
  balancingId,
  smallFilesId,
  paimonId,
  expansionId,
  alluxioId,
  monitoringId,
} as const;
