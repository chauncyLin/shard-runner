# CMP-01：Spark OOM、数据倾斜与 Shuffle 失败诊断

**适用能力**：用执行计划、内存、GC、分区、Task、Executor 与 Shuffle 服务证据区分三类 Spark 故障。  
**后续考核**：[CMP-01](../../scenario-packs/compute-authority-pack.md#cmp-01spark-oom倾斜或-shuffle-失败)  
**独立练习证据包**：[CMP-01 A/B/C/D 变体](../../practice-packs/compute/CMP-01-spark-diagnosis-variants.md)  
**前提**：只操作合成数据与沙盒作业。

---

## 1. 学习目标与系统模型

Spark 将逻辑计划编译为物理计划，再拆成 stage、partition 与 Task。Driver 负责调度；Executor 执行 Task、管理内存并写出 Shuffle 文件；Shuffle service 或外部存储负责让下游拉取已完成的 map 输出。`spark.executor.memory`、memory overhead、分区大小与并发 Task 共同决定压力，不能把任一指标当作唯一根因。

完成后应能解释：

- **OOM**：Driver 或 Executor 的堆、overhead 或容器限制耗尽，通常有 OOM、GC 失控或 Executor 丢失证据。
- **数据倾斜**：少数 partition 明显大或少数 Task 持续更久；整体内存增加未必解决热点键。
- **fetch failure**：reduce Task 无法获取 map 输出，需追溯 Executor 丢失、Shuffle 服务记录或输出文件可用性。

## 2. 证据逐项解释与诊断推理

| 证据 | 回答的问题 | 不能单独证明什么 |
|---|---|---|
| `EXPLAIN FORMATTED` / Spark UI SQL plan | Join、Exchange、聚合与 stage 边界在哪里 | 哪个进程已经 OOM |
| Executor/Driver memory、peak memory、GC time | 是否存在内存或 GC 压力 | 是否由倾斜键造成 |
| partition size、records、Task duration | 是否有长尾与数据分布不均 | Shuffle 服务可用性 |
| Executor lost、container exit | 进程是否消失及退出原因 | 下游 fetch 的唯一原因 |
| Shuffle service 日志 | map 输出为何不可拉取 | 查询计划是否高效 |

诊断顺序：先锁定同一作业、数据版本、配置和时间窗；读取物理计划；再将长尾 Task、分区大小、GC 和 Executor 事件对齐。若大多数 Executor 同时接近内存上限且有 `OutOfMemoryError`，OOM 假设更强。若单一 reduce partition 是其他分区十倍且长尾集中，先验证倾斜。若 fetch error 紧随 Executor 丢失或 Shuffle 服务错误，优先检查输出保留与服务链路。三个现象可同时出现，因此必须写明证据不足项。

## 3. 安全、受控优化与回滚

禁止“只加内存”、直接重启生产作业或不看计划。只在沙盒对同一合成输入做**单变量**实验，例如仅调整 partition 数、仅处理热点键，或仅修正已证实的内存边界。保留原始配置、时长、Shuffle bytes、失败率和分区分布。

成功标准应预先写明，例如 P95 Task 时长下降 30%，无 Executor 丢失，Shuffle read/write 不恶化超过 10%。停止条件：错误率上升、GC 占比持续高于基线、容器退出或超出资源预算。失败时恢复原配置并清理测试输出。

## 4. 完整合成案例

**题面**：测试作业 `orders_rollup` 从 18 分钟变为 51 分钟，随后出现 `FetchFailedException`。禁止操作生产。

| 同一窗口证据 | 观察 |
|---|---|
| 物理计划 | `SortMergeJoin` 后有 `Exchange hashpartitioning(customer_id, 400)` |
| 分区与 Task | 399 个 reduce Task 为 40–110 MiB、1–3 分钟；1 个为 8.1 GiB、37 分钟 |
| Executor | 长 Task 所在 Executor GC 41%，最终 `ExecutorLostFailure`，容器退出码 137 |
| Shuffle 服务 | 下游失败时找不到该 Executor 的 map 输出 |

**推理**：fetch failure 是直接错误，Executor 丢失是近因；8.1 GiB 的 `customer_id` 分区和高 GC 支持倾斜诱发内存压力。仅增加所有 Executor 内存不能验证该因果。

**方案**：保存配置；在同输入副本上仅对热点键做 salt/两阶段聚合，其他参数不动。比较计划、最大分区、P95 Task、GC、Shuffle bytes 与成功率。若最大分区未显著下降、Shuffle 增长超预算或出现新失败，停止、恢复原配置、删除测试路径。报告应说明尚需确认 container memory overhead 与 Shuffle 服务保留策略。

## 5. 常见错误

1. 把 `FetchFailedException` 当成唯一根因，忽略产生 map 输出的 Executor。
2. 把“Task 慢”直接当成内存不足，未看分区大小和热点键。
3. 同时改 AQE、内存、并行度，导致没有可解释的结论。
4. 用不同数据集比较优化前后结果。

## 6. 渐进练习与变体

- **A 基础识别**：给出 OOM 栈、GC 72% 与均匀分区，列出支持 OOM 的最小证据及一个仍待排除项。
- **B 相邻症状**：所有 Task 都变慢但分区均匀、Executor 无丢失、Shuffle 服务有超时。说明为什么不能诊断为倾斜，并提出下一项证据。
- **C 干扰与约束**：一个分区 6 GiB，且同窗有 Executor preemption。只能在沙盒改一个变量。写出竞争假设、成功阈值、停止条件与回滚。
- **D 综合复盘**：对上述案例写五段报告：范围、证据链、置信度/缺口、受控验证、恢复记录。

进入场景前，学习者须能给出 OOM、倾斜、fetch failure 各自至少两类证据，并说明恢复原配置的方法。

## 7. 官方资料与版本锁定

- [Spark SQL performance tuning](https://spark.apache.org/docs/latest/sql-performance-tuning.html)
- [Spark configuration](https://spark.apache.org/docs/latest/configuration.html)
- [Spark monitoring and instrumentation](https://spark.apache.org/docs/latest/monitoring.html)

发布练习时记录 Spark 发行版本、官方文档 URL 与检索日期；将它们锁入场景记录。升级 Spark、Shuffle service 或资源调度器后，重新审核默认值、指标名称和答案阈值。