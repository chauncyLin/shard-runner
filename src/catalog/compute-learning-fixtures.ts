import type { BaselineComparison } from "../domain/baseline.js";
import type { KnowledgeDomain, LearningUnit } from "../domain/content.js";
import { ids, type KnowledgeDomainId, type LearningUnitId, type ScenarioId, type SourceRecordId } from "../domain/identifiers.js";
import type { Question } from "../domain/question.js";
import type { SourceRecord } from "../domain/source.js";

/**
 * Published-content-ready fixtures for compute-layer instruction. They contain
 * synthetic diagnostic symptoms only and never direct a learner to a production target.
 */
export const computeDomainId = ids.knowledgeDomain("compute-layer");
export const computeFixtureVersion = ids.contentVersion("compute-fixture-draft");

const unitId = (name: string): LearningUnitId => ids.learningUnit(`compute-${name}`);
const questionId = (name: string) => ids.question(`compute-${name}-assessment`);
const scenarioId = (name: string) => ids.scenario(`compute-${name}-scenario`);

export const computeUnitIds = {
  sparkDiagnostics: unitId("spark-memory-shuffle-plans"),
  sparkOptimization: unitId("spark-aqe-partition-broadcast"),
  flinkStateAndLatency: unitId("flink-checkpoint-state-backpressure"),
  flinkExactlyOnce: unitId("flink-exactly-once-watermarks"),
  kyuubi: unitId("kyuubi-parameters-multi-tenancy"),
  celeborn: unitId("celeborn-partition-rate-disk"),
  alluxio: unitId("alluxio-compute-cache-ufs"),
  operator: unitId("spark-flink-operator-resources"),
  monitoring: unitId("compute-monitoring-alerts"),
  hiveMetastore: unitId("hive-metastore-schema-consistency"),
} as const;

const sourceIds = {
  spark: ids.sourceRecord("apache-spark-documentation"),
  flink: ids.sourceRecord("apache-flink-documentation"),
  kyuubi: ids.sourceRecord("apache-kyuubi-documentation"),
  celeborn: ids.sourceRecord("apache-celeborn-documentation"),
  alluxio: ids.sourceRecord("alluxio-documentation"),
  operator: ids.sourceRecord("spark-flink-kubernetes-operator-documentation"),
  metastore: ids.sourceRecord("apache-hive-metastore-documentation"),
} as const satisfies Record<string, SourceRecordId>;

const feedback = (nextLearningAction: string) => ({
  correct: "正确。请在更改配置前记录证据。",
  incorrect: "复核本单元的诊断证据，并将其与所述症状比较。",
  incomplete: "请先选择答案，再提交评估。",
  nextLearningAction,
});

const multipleChoice = (
  name: string,
  unit: LearningUnitId,
  prompt: string,
  options: readonly string[],
  correctOption: string,
): Question => ({
  id: questionId(name),
  unitId: unit,
  kind: "multiple-choice",
  prompt,
  options: options.map((text, index) => ({ id: `${name}-${index + 1}`, text })),
  answerRule: { kind: "multiple-choice", correctOptionIds: [`${name}-${options.indexOf(correctOption) + 1}`], selectionMode: "exact-set" },
  feedback: feedback(`复核 ${unit} 的证据，并重新完成受限的沙盒练习。`),
  contentVersion: computeFixtureVersion,
});

const questionIds = {
  sparkOom: questionId("spark-oom"),
  sparkSkew: questionId("spark-skew"),
  sparkShuffle: questionId("spark-shuffle-failure"),
  sparkAqe: questionId("spark-aqe-comparison"),
  flinkCheckpoint: questionId("flink-checkpoint"),
  flinkBackpressure: questionId("flink-backpressure"),
  flinkWatermark: questionId("flink-watermark"),
  kyuubi: questionId("kyuubi-isolation"),
  celeborn: questionId("celeborn-shuffle-stability"),
  alluxio: questionId("alluxio-compute-cache"),
  operator: questionId("operator-elasticity"),
  monitoring: questionId("compute-alert-condition"),
  metastore: questionId("metastore-inconsistency"),
} as const;

export const computeAssessmentFixtures: readonly Question[] = [
  multipleChoice("spark-oom", computeUnitIds.sparkDiagnostics, "在较大分区到达后，一个合成的 Spark 执行器因 OOM 而失败。应首先检查哪些证据？", ["执行器内存指标和物理执行计划", "仅驱动程序主机名", "生产环境重启历史"], "执行器内存指标和物理执行计划"),
  multipleChoice("spark-skew", computeUnitIds.sparkDiagnostics, "在受限的 Spark 测试中，哪项观察结果支持数据倾斜诊断？", ["一个任务处理的数据远多于同级任务", "所有任务同时完成", "该作业没有阶段"], "一个任务处理的数据远多于同级任务"),
  multipleChoice("spark-shuffle-failure", computeUnitIds.sparkDiagnostics, "诊断 Spark Shuffle 拉取失败时，哪种记录最相关？", ["Shuffle 服务和执行器丢失证据", "一个 UI 颜色偏好设置", "一个无关的 DNS 区域"], "Shuffle 服务和执行器丢失证据"),
  multipleChoice("spark-aqe-comparison", computeUnitIds.sparkOptimization, "在沙盒中启用 AQE 前，学习者必须记录什么？", ["时长和 Shuffle 数据量的变更前基线", "一项覆盖整个生产环境的配置变更", "仅变更后的值"], "时长和 Shuffle 数据量的变更前基线"),
  multipleChoice("flink-checkpoint", computeUnitIds.flinkStateAndLatency, "哪些证据有助于区分 Flink Checkpoint 延迟与一般延迟？", ["Checkpoint 时长、对齐情况和状态后端指标", "一个仪表板主题", "一个 Spark 广播大小"], "Checkpoint 时长、对齐情况和状态后端指标"),
  multipleChoice("flink-backpressure", computeUnitIds.flinkStateAndLatency, "Flink 反压的第一个受限诊断步骤是什么？", ["按算子比较忙碌、空闲和受反压时间", "立即删除状态", "提高每一项并行度设置"], "按算子比较忙碌、空闲和受反压时间"),
  multipleChoice("flink-watermark", computeUnitIds.flinkExactlyOnce, "哪项控制可在保持事件时间推进的同时处理乱序事件？", ["水位线策略", "随机重试", "仅增大 JVM 堆"], "水位线策略"),
  multipleChoice("kyuubi-isolation", computeUnitIds.kyuubi, "Kyuubi 的哪项功能可隔离租户会话及其资源设置？", ["按用户或按组的会话隔离", "一个共享的无边界会话", "一个文件系统挂载选项"], "按用户或按组的会话隔离"),
  multipleChoice("celeborn-shuffle-stability", computeUnitIds.celeborn, "对于 Celeborn Shuffle 稳定性症状，应检查什么？", ["分区分布、速率限制和工作节点磁盘压力", "仅 SQL 格式", "一个浏览器缓存"], "分区分布、速率限制和工作节点磁盘压力"),
  multipleChoice("alluxio-compute-cache", computeUnitIds.alluxio, "哪些证据表明 Alluxio 计算工作负载是否受益于缓存？", ["缓存命中率和 UFS 读取行为", "仅任务名称", "一个数据库密码"], "缓存命中率和 UFS 读取行为"),
  multipleChoice("operator-elasticity", computeUnitIds.operator, "测试 Spark 或 Flink Operator 弹性时，必须限制什么？", ["资源请求、限制和调度范围", "所有集群命名空间", "一个不受限制的自动扩缩目标"], "资源请求、限制和调度范围"),
  multipleChoice("compute-alert-condition", computeUnitIds.monitoring, "哪一组包含必需的计算监控条件？", ["作业成功率、运行时长、资源利用率和排队时间", "仅源代码行数", "仅节点标签"], "作业成功率、运行时长、资源利用率和排队时间"),
  multipleChoice("metastore-inconsistency", computeUnitIds.hiveMetastore, "诊断 Hive Metastore 架构不一致时，学习者应比较什么？", ["表定义、分区元数据和声明的架构", "一条生产环境 DROP 命令", "仅查询作者"], "表定义、分区元数据和声明的架构"),
];

const scenarioIdsByUnit = (name: string): readonly ScenarioId[] => [scenarioId(name)];

export const computeLearningUnits: readonly LearningUnit[] = [
  { id: computeUnitIds.sparkDiagnostics, topic: "Spark 内存、Shuffle 和执行计划诊断", objective: "根据受限作业证据和物理计划诊断 OOM、数据倾斜和 Shuffle 失败。", learningContent: "建立执行器和驱动程序内存模型，检查物理计划和 Shuffle 边界，然后在沙盒中关联执行器丢失、倾斜分区和拉取失败。", sourceIds: [sourceIds.spark], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [], questionIds: [questionIds.sparkOom, questionIds.sparkSkew, questionIds.sparkShuffle], scenarioIds: scenarioIdsByUnit("spark-diagnostic"), capabilityTags: ["Spark", "内存模型", "Shuffle", "执行计划", "OOM", "数据倾斜", "Shuffle 失败"], safetyNotes: ["使用合成数据和受限的作业目标。", "不要更改生产环境的执行器设置。"], specialization: "general", domainIds: [computeDomainId] },
  { id: computeUnitIds.sparkOptimization, topic: "Spark AQE、动态分区和广播连接优化", objective: "将受限的 Spark 优化与保留的变更前后 Operational_Baselines 进行比较。", learningContent: "针对相同的合成工作负载测试 AQE、动态分区大小和广播连接。在判断优化是否有益前，保留时长和 Shuffle 数据量基线。", sourceIds: [sourceIds.spark], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [computeUnitIds.sparkDiagnostics], questionIds: [questionIds.sparkAqe], scenarioIds: scenarioIdsByUnit("spark-optimization"), capabilityTags: ["Spark", "AQE", "动态分区", "广播连接", "运维基线"], safetyNotes: ["仅将变更应用于沙盒配置。", "比较后恢复先前的配置。"], specialization: "general", domainIds: [computeDomainId] },
  { id: computeUnitIds.flinkStateAndLatency, topic: "Flink Checkpoint、状态、反压和延迟诊断", objective: "使用算子和状态后端证据诊断 Checkpoint 延迟、状态增长、反压和延迟。", learningContent: "在实施受限修复前，检查 Checkpoint 时序、对齐情况、状态大小、算子的忙碌/空闲/受反压时间和端到端延迟。", sourceIds: [sourceIds.flink], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [], questionIds: [questionIds.flinkCheckpoint, questionIds.flinkBackpressure], scenarioIds: scenarioIdsByUnit("flink-state"), capabilityTags: ["Flink", "Checkpoint", "状态后端", "反压", "状态增长", "延迟"], safetyNotes: ["使用可重放的合成事件。", "在更改保留策略或并行度前捕获状态。"], specialization: "general", domainIds: [computeDomainId] },
  { id: computeUnitIds.flinkExactlyOnce, topic: "Flink 恰好一次处理和水位线", objective: "为乱序实时数据配置并验证恰好一次结果和水位线处理。", learningContent: "使用受控的重复和延迟事件，验证经 Checkpoint 保护的恰好一次 Sink 行为和明确的水位线策略。", sourceIds: [sourceIds.flink], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [computeUnitIds.flinkStateAndLatency], questionIds: [questionIds.flinkWatermark], scenarioIds: scenarioIdsByUnit("flink-exactly-once"), capabilityTags: ["Flink", "恰好一次", "水位线", "乱序数据"], safetyNotes: ["仅针对合成主题和测试 Sink 运行。", "验证后停止测试作业并清除合成记录。"], specialization: "general", domainIds: [computeDomainId] },
  { id: computeUnitIds.kyuubi, topic: "Kyuubi 参数管理和多租户隔离", objective: "在保持租户隔离的同时管理 Kyuubi 会话参数。", learningContent: "在非生产会话中检查会话配置、资源控制以及按用户或按组的隔离。", sourceIds: [sourceIds.kyuubi], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [computeUnitIds.sparkDiagnostics], questionIds: [questionIds.kyuubi], scenarioIds: scenarioIdsByUnit("kyuubi"), capabilityTags: ["Kyuubi", "参数", "多租户", "会话隔离"], safetyNotes: ["仅使用测试租户。", "记录并恢复先前的会话参数。"], specialization: "general", domainIds: [computeDomainId] },
  { id: computeUnitIds.celeborn, topic: "Celeborn 分区、速率限制、磁盘管理和 Shuffle 稳定性", objective: "通过分区、速率和磁盘证据诊断 Celeborn Shuffle 不稳定。", learningContent: "比较分区分布、速率限制和工作节点磁盘使用情况，以隔离合成的 Shuffle 稳定性失败。", sourceIds: [sourceIds.celeborn], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [computeUnitIds.sparkDiagnostics], questionIds: [questionIds.celeborn], scenarioIds: scenarioIdsByUnit("celeborn"), capabilityTags: ["Celeborn", "分区", "速率限制", "磁盘管理", "Shuffle 稳定性"], safetyNotes: ["使用受限的测试作业。", "不要将清空工作节点磁盘作为诊断操作。"], specialization: "general", domainIds: [computeDomainId] },
  { id: computeUnitIds.alluxio, topic: "用于计算工作负载的 Alluxio 缓存和 UFS 行为", objective: "评估计算工作负载中的 Alluxio 缓存命中行为和 UFS 读取。", learningContent: "使用合成工作负载证据比较缓存命中、可用时的短路读取、UFS 映射和热数据放置。", sourceIds: [sourceIds.alluxio], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [computeUnitIds.sparkDiagnostics], questionIds: [questionIds.alluxio], scenarioIds: scenarioIdsByUnit("alluxio-compute"), capabilityTags: ["Alluxio", "缓存", "UFS", "计算集成", "热数据"], safetyNotes: ["使用测试挂载和合成数据。", "练习后还原测试缓存指令。"], specialization: "alluxio", alluxioClassification: "compute", domainIds: [computeDomainId] },
  { id: computeUnitIds.operator, topic: "Kubernetes Spark 和 Flink Operator 资源、弹性和调度", objective: "为 Spark 和 Flink 作业配置受限的 Operator 资源、弹性和调度设置。", learningContent: "设置明确的资源请求和限制，检查调度程序放置情况，并在具有明确清理路径的沙盒命名空间中测试弹性。", sourceIds: [sourceIds.operator], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [computeUnitIds.sparkDiagnostics, computeUnitIds.flinkStateAndLatency], questionIds: [questionIds.operator], scenarioIds: scenarioIdsByUnit("operator"), capabilityTags: ["Kubernetes", "Spark-Operator", "Flink-Operator", "资源", "弹性", "调度"], safetyNotes: ["使用经批准的非生产命名空间。", "设置资源上限，并在验证后删除测试资源。"], specialization: "general", domainIds: [computeDomainId] },
  { id: computeUnitIds.monitoring, topic: "计算监控和告警条件", objective: "为作业成功率、运行时长、资源利用率和排队时间定义告警。", learningContent: "为成功率、时长、利用率和排队时间信号创建具有明确阈值、路由和验证的合成告警条件。", sourceIds: [sourceIds.spark, sourceIds.flink], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [computeUnitIds.sparkDiagnostics, computeUnitIds.flinkStateAndLatency], questionIds: [questionIds.monitoring], scenarioIds: scenarioIdsByUnit("compute-monitoring"), capabilityTags: ["监控", "作业成功率", "运行时长", "资源利用率", "排队时间", "告警"], safetyNotes: ["使用测试告警和限速的通知路由。", "验证后移除合成告警规则。"], specialization: "general", domainIds: [computeDomainId] },
  { id: computeUnitIds.hiveMetastore, topic: "Hive Metastore 表架构管理和不一致诊断", objective: "在不进行破坏性元数据变更的情况下管理表架构并诊断元数据不一致。", learningContent: "在测试目录中比较声明的表架构、分区元数据和 Metastore 记录，然后记录可逆的修正。", sourceIds: [sourceIds.metastore], contentVersion: computeFixtureVersion, prerequisiteUnitIds: [], questionIds: [questionIds.metastore], scenarioIds: scenarioIdsByUnit("hive-metastore"), capabilityTags: ["Hive-Metastore", "表架构", "元数据", "不一致诊断"], safetyNotes: ["使用隔离的测试目录。", "变更前备份元数据并记录回退方法。"], specialization: "general", domainIds: [computeDomainId] },
];

export const computeSourceFixtures: readonly SourceRecord[] = [
  { id: sourceIds.spark, title: "Apache Spark 文档", publisher: "Apache Software Foundation", url: ids.url("https://spark.apache.org/docs/latest/"), versionOrPublicationDate: "Spark 最新文档", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [computeUnitIds.sparkDiagnostics, computeUnitIds.sparkOptimization, computeUnitIds.monitoring], supportedProjectIds: [], contentVersion: computeFixtureVersion },
  { id: sourceIds.flink, title: "Apache Flink 文档", publisher: "Apache Software Foundation", url: ids.url("https://nightlies.apache.org/flink/flink-docs-stable/"), versionOrPublicationDate: "Flink 稳定版文档", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [computeUnitIds.flinkStateAndLatency, computeUnitIds.flinkExactlyOnce, computeUnitIds.monitoring], supportedProjectIds: [], contentVersion: computeFixtureVersion },
  { id: sourceIds.kyuubi, title: "Apache Kyuubi 文档", publisher: "Apache Software Foundation", url: ids.url("https://kyuubi.readthedocs.io/"), versionOrPublicationDate: "Kyuubi 文档", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [computeUnitIds.kyuubi], supportedProjectIds: [], contentVersion: computeFixtureVersion },
  { id: sourceIds.celeborn, title: "Apache Celeborn 文档", publisher: "Apache Software Foundation", url: ids.url("https://celeborn.apache.org/docs/latest/"), versionOrPublicationDate: "Celeborn 最新文档", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [computeUnitIds.celeborn], supportedProjectIds: [], contentVersion: computeFixtureVersion },
  { id: sourceIds.alluxio, title: "Alluxio 文档", publisher: "Alluxio", url: ids.url("https://docs.alluxio.io/"), versionOrPublicationDate: "Alluxio 文档", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [computeUnitIds.alluxio], supportedProjectIds: [], contentVersion: computeFixtureVersion },
  { id: sourceIds.operator, title: "Spark 和 Flink Kubernetes Operator 文档", publisher: "Kubeflow 和 Apache Flink", url: ids.url("https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-main/"), versionOrPublicationDate: "Operator 文档", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [computeUnitIds.operator], supportedProjectIds: [], contentVersion: computeFixtureVersion },
  { id: sourceIds.metastore, title: "Apache Hive 文档", publisher: "Apache Software Foundation", url: ids.url("https://hive.apache.org/docs/"), versionOrPublicationDate: "Hive 文档", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [computeUnitIds.hiveMetastore], supportedProjectIds: [], contentVersion: computeFixtureVersion },
];

export const sparkOptimizationBaselineComparison: BaselineComparison = {
  before: { metricName: "作业时长", scope: "合成的类 TPC-DS 基准测试 / query-17", timeWindow: { start: "2025-02-20T10:00:00.000Z", end: "2025-02-20T10:15:00.000Z" }, value: 900, unit: "秒", captureMethod: "Spark 事件日志时长测量", evidence: { kind: "source", sourceId: sourceIds.spark } },
  after: { metricName: "作业时长", scope: "合成的类 TPC-DS 基准测试 / query-17", timeWindow: { start: "2025-02-20T11:00:00.000Z", end: "2025-02-20T11:12:00.000Z" }, value: 720, unit: "秒", captureMethod: "启用 AQE 后的 Spark 事件日志时长测量", evidence: { kind: "source", sourceId: sourceIds.spark } },
};

export const computeLearningDomain: KnowledgeDomain = {
  id: computeDomainId,
  name: "compute-layer",
  description: "与来源关联的计算运维、优化和诊断学习单元。",
  unitIds: computeLearningUnits.map((unit) => unit.id),
};
