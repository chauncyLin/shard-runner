# CMP-02：Spark AQE 与 Join 优化验证

**适用能力**：把 AQE、分区和 broadcast Join 当作可证伪假设，而不是固定配方。  
**后续考核**：[CMP-02](../../scenario-packs/compute-authority-pack.md#cmp-02aqe-与-join-优化)  
**独立练习证据包**：[CMP-02 A/B/C/D 变体](../../practice-packs/compute/CMP-02-aqe-join-optimization-variants.md)  
**前提**：同一合成数据、同一查询和测试作业。

---

## 1. 系统模型、术语与目标

Catalyst 先生成初始物理计划；Adaptive Query Execution（AQE）可在运行时根据统计信息合并 Shuffle 分区、处理倾斜或切换 Join 策略。broadcast Join 将小侧发送到 Executor，减少大规模 Shuffle，但受 `spark.sql.autoBroadcastJoinThreshold`、实际大小和 Executor 内存约束。分区数影响调度开销与单 Task 数据量。

学习目标是：从前后**计划、时长、Shuffle 量和成本**中判断优化是否成立，并保留可重复的回退路径。

## 2. 证据解释与推理

| 证据 | 用途 | 误用风险 |
|---|---|---|
| 数据快照/统计信息 | 证明输入相同、大小可比 | 不同日期或过滤条件不能比较 |
| 优化前后 `EXPLAIN` 与运行计划 | 识别 Join、Exchange、AQE 实际改变 | 配置开启不代表计划已改变 |
| wall-clock、P50/P95 Task | 衡量收益与长尾 | 单次更快可能是缓存或集群噪声 |
| Shuffle read/write | 检查是否转移或减少网络/磁盘成本 | 只看总耗时会掩盖资源代价 |
| CPU-hours、Executor-hours | 评估成本与资源预算 | 不能把测试成本外推生产 |

推理先从基线开始：固定查询文本、输入版本、并发度、缓存状态和资源规格，重复至少两次。一次只测试 AQE、分区或 broadcast Join。若计划改为 broadcast 且时长下降，但小侧接近阈值或 Executor peak memory 上升，应把稳定性风险写入结论；“更快一次”不是通过条件。

## 3. 安全、验证、停止与回滚

禁止同时改多项、无基线比较，或将测试结论直接外推生产。广播前确认小侧在最坏情况下仍低于获批内存边界。实验只用测试作业，保存原始 SQL、配置、数据标识与结果。

成功阈值例：中位时长降低 20%，P95 不恶化，Shuffle bytes 与 CPU-hours 在预算内。停止条件：广播超出内存边界、失败/重试增加、结果校验不一致或资源成本超预算。回滚就是恢复原始 SQL hint/配置，并清除测试缓存。

## 4. 完整合成案例

查询 `daily_sales` 对 4 TiB facts 与 38 MiB dimension 做 Join。基线两次为 32、33 分钟，Shuffle write 1.4 TiB。初始计划是 `SortMergeJoin`。测试 A 仅开启 AQE，运行计划将 1,200 个 Shuffle 分区合并为 310 个，耗时 28、29 分钟，Shuffle 仍为 1.36 TiB。测试 B 在相同基线下仅增加 `BROADCAST(dim)`，计划为 `BroadcastHashJoin`，耗时 20、21 分钟，Shuffle 0.18 TiB，Executor peak memory 从 5.2 升到 6.0 GiB，低于 10 GiB 限额。

**结论**：证据支持测试 B 对该固定快照的收益。它不证明未来 dimension 增长后仍安全。保留 AQE/广播原始开关和 10 GiB 保护线；若 dimension 统计值超过批准阈值、内存失败或结果校验不一致，去除 hint 并恢复基线配置。

## 5. 反例与误区

- 仅说“打开 AQE”而没有运行计划，无法确认实际策略。
- 把不同输入、不同缓存状态的耗时放进同一比较表。
- 看到小表就广播，不检查最大大小、序列化与 Executor 内存。
- 只报告速度，不报告 Shuffle 与成本。

## 6. 渐进练习与变体

- **A**：解释 `SortMergeJoin` 与 `BroadcastHashJoin` 的主要数据移动差异。
- **B**：某次优化快 15%，但输入少 30%。列出为何结果无效及所需对照。
- **C**：AQE 已缩并分区，广播可更快但 dimension 大小接近阈值。设计单变量实验与停止条件。
- **D**：审阅一份“同时调 AQE、分区、广播”提案，重写成可重复实验、成功标准和回退配置。

## 7. 官方资料与版本锁定

- [Spark SQL performance tuning](https://spark.apache.org/docs/latest/sql-performance-tuning.html)
- [Spark SQL configuration](https://spark.apache.org/docs/latest/configuration.html)
- [Spark SQL performance tuning: Adaptive Query Execution](https://spark.apache.org/docs/latest/sql-performance-tuning.html#adaptive-query-execution)

记录 Spark 版本、文档检索日期、输入快照 ID 与所有默认/覆盖配置。版本升级后重跑基线并复核 AQE 与 broadcast 默认阈值。