# 计算层学习包

| 单元 | 核心学习内容 | 理解验证 | 准入场景 |
|---|---|---|---|
| Spark 诊断 | 执行计划、分区、Task、Executor、内存和 Shuffle 共同解释作业行为。 | OOM、倾斜、fetch failure 的关键证据分别是什么？ | CMP-01 |
| Spark 优化 | AQE、动态分区、广播 Join 是假设，需用同工作负载前后计划、时长和 Shuffle 量验证。 | 为什么“更快一次”不等于优化成立？ | CMP-02 |
| Flink 状态 | Checkpoint、对齐、State Backend、busy/idle/backpressured 时间和延迟需要联合分析。 | 如何区分反压与状态膨胀？ | CMP-03 |
| 事件时间 | Watermark 定义事件时间进度；精确一次依赖端到端语义与可验证 sink。 | 乱序、迟到、重复的业务差异是什么？ | CMP-04 |
| Kyuubi | 多租户依赖会话隔离和资源边界，不能让一个租户无限制占用资源。 | 隔离要验证哪些行为？ | CMP-05 |
| Celeborn | 分区分布、速率限制、Worker 磁盘压力影响 Shuffle 稳定性。 | 为什么不能先清空磁盘？ | CMP-06 |
| Alluxio 计算缓存 | 热数据、命中率、UFS 读取与延迟决定缓存是否有效。 | 如何证明缓存策略带来收益？ | CMP-07 |
| Operator | K8s 中必须明确 namespace、requests/limits、调度约束、清理路径。 | 为什么弹性也必须有资源上限？ | CMP-08 |
| 作业可观测性 | 成功率、耗时、资源利用率、排队时间须有基线、窗口和告警闭环。 | 哪些指标是症状，哪些可能是原因？ | CMP-09 |
| Metastore | 表定义、声明 schema、分区元数据不一致时先只读比对，再做可逆修正。 | 为什么不能先执行破坏性元数据操作？ | CMP-10 |

官方来源与考核边界见 `scenario-packs/compute-authority-pack.md`。