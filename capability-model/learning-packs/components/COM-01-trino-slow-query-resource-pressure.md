# COM-01：Trino 慢查询与资源压力

**适用能力**：以 Coordinator、Worker、Connector、查询计划和同一时间窗的资源证据诊断 Trino 慢查询。  
**后续考核**：[COM-01](../../scenario-packs/component-authority-pack.md#com-01trino-慢查询与资源压力)  
**独立练习证据包**：[COM-01 A/B/C/D 变体](../../practice-packs/components/COM-01-trino-slow-query-resource-pressure-variants.md)  
**前提与边界**：理解 SQL、分布式查询和基本容量指标。只可使用合成或获批的非生产集群、测试 catalog 与批准的只读观察权限；不取消未知查询，不把加 Worker 当作默认修复。

## 1. 学习目标

完成本单元后，应能：

1. 说明 Coordinator 如何解析、优化和调度查询，Worker 如何执行 split、交换中间结果和报告内存。
2. 区分排队、规划、执行、阻塞与获取结果阶段，避免把总时长一律归因于 CPU。
3. 用查询计划、执行阶段、Worker 内存/CPU、Connector 统计和时间窗建立可证伪的假设。
4. 在测试查询上做一次可撤销的、单变量的优化，并以前后延迟、资源和结果正确性验证它。

## 2. 系统模型、术语与最小诊断法

Trino 的 **Coordinator** 接收 SQL、选择 Connector、生成并分发 stage/task；**Worker** 从数据源读取 split、执行算子并在 stage 间交换数据。查询慢可能发生在排队（资源或并发限制）、规划（元数据/复杂 SQL）、执行（扫描、join、聚合、倾斜）、阻塞（交换、内存、下游 Connector）或客户端获取结果。Connector 是数据源边界，源端限流、文件布局和统计缺失都能使 Trino 看起来“很慢”。

先写清楚 `query id、用户路径、catalog/schema、开始结束时间、正常基线、受影响范围`。随后只保留少量候选：计划导致扫描/交换过大、数据或 join 倾斜、Worker 内存压力、CPU 竞争、Connector/源端延迟。收集同一窗口的证据；单个“CPU 高”或一张 `EXPLAIN` 不能证明根因。

## 3. 证据逐项解释

| 证据 | 回答的问题 | 不能单独证明什么 | 下一步 |
|---|---|---|---|
| Coordinator 查询详情（queued/planning/analysis/execution/elapsed） | 慢在哪个阶段，是否排队 | 具体算子或数据源根因 | 对齐 stage/task 与集群资源 |
| `EXPLAIN` / `EXPLAIN ANALYZE` | 扫描、过滤下推、join 分布、聚合和估计行数 | 实际运行时每台 Worker 的压力 | 与实际统计、任务分布比对 |
| Worker 状态、内存池与 CPU | 是否有总体或局部资源压力 | SQL 逻辑一定有问题 | 找到对应 query/task 和持续时间 |
| stage/task 输入、输出、阻塞与运行时间 | 是否存在倾斜、重分区或交换等待 | 下游源端正常 | 检查慢 task 和 Connector 指标 |
| Connector/源端读延迟、错误、限流 | 数据读取是否是限制因素 | Trino Worker 没有竞争 | 检查同窗其他查询与源端基线 |

**证据链示例**：同一 10 分钟内，查询执行阶段增长；计划显示大表扫描后广播 join；一组 task 输入量显著大于中位数并占用较多内存；Connector 读取延迟稳定。该链支持数据倾斜或 join 分布选择，不支持“先扩容”的结论。若只有总时长，则结论必须是证据不足。

## 4. 诊断与安全决策

| 观察组合 | 候选方向 | 要排除的项 | 可接受下一步 | 禁止动作 |
|---|---|---|---|---|
| queued 升高，执行短，集群并发/资源接近上限 | 容量或准入竞争 | 单个异常查询、资源组策略 | 观察受限范围的并发与资源组；测试时段复现 | 直接全局加资源或取消未知查询 |
| 一个 stage 输入/耗时远高于其他 task | 数据倾斜或热点 split | Worker 故障、源端限流 | 在副本数据上检查键分布、分区和 join 条件 | 盲改 session 属性 |
| 内存接近限制且 spill/blocked 增多 | 宽行、聚合/join 工作集或并发压力 | 计划估计偏差、其他查询竞争 | 缩小测试数据，单变量比较谓词/预聚合/并发 | 提高全局内存限制 |
| CPU 高、读延迟和计划正常 | 计算密集算子或共享竞争 | 其他作业、节点异常 | 比较算子 CPU 和同窗查询 | 仅凭 CPU 高扩容 |
| Connector 读延迟与慢查询同步 | 源端/网络/文件布局 | Trino 计划和 Worker 饱和 | 以同一 Connector 的对照查询验证 | 在未授权源端改配置 |

## 5. 受控变更、验证、停止与回滚

变更前记录 query id、测试数据版本、原 SQL/session 属性、计划、P50/P95 时长、扫描字节、峰值内存、CPU、结果校验查询。只选择一个假设对应的一个变量，例如在测试 SQL 增加可下推过滤、改写预聚合，或在批准窗口调低该测试查询并发。不得同时改 SQL、表布局与资源配置。

成功标准是：结果集与基线一致（计数、校验和或业务不变量），在相同数据和负载口径下时长及目标资源下降，且没有增加失败、spill 或影响相邻查询。若延迟恶化、内存告警、结果不一致或超出测试范围，立即停止；恢复原 SQL/session 配置并保留对比证据。生产采用前仍需变更审批和独立回滚演练。

## 6. 合成案例：月度报表从 45 秒变为 9 分钟

**题面**：沙盒报表在 14:00–14:20 变慢。Coordinator 显示 planning 2 秒、execution 535 秒；Worker 整体 CPU 55%，但三个 task 的输入为其他 task 中位数的 18 倍，峰值内存接近限制。计划显示订单表和客户表 join 后聚合。Connector 读取 P95 与上午基线相近。

**先问**：数据量、SQL 与统计是否变化？慢 task 是否对应同一 join key？相同窗口是否有其他查询竞争？是否允许在隔离 catalog 运行 `EXPLAIN ANALYZE`？

**判断**：证据更支持 join key 倾斜/数据分布问题；它不证明所有 Worker 容量不足，也不支持取消任何未知查询。

**最小验证**：在测试副本统计 join key 分布；仅改写测试 SQL，使过滤和预聚合在 join 前发生；比较计划、结果计数/金额校验、P95、扫描字节、慢 task 与峰值内存。若结果不同、扫描上升或内存超过护栏，停止并恢复原 SQL。汇报应写明影响范围、证据、置信度、未知项和回退结果。

## 7. 常见误区与安全边界

1. 把总 `elapsed` 当作 Worker CPU 问题，忽略 queued、planning 和 blocked。
2. 只看逻辑计划，不检查实际 task 倾斜和源端读取。
3. 在没有结果校验时宣称“更快即更好”。
4. 同时改 SQL、表设计和资源，导致无法归因。
5. 取消未知 query、跨范围终止用户作业或仅因内存高扩容。

## 8. A/B/C/D 变体练习

### A：基础识别
给出一条查询的各阶段耗时和计划。说明还缺哪三类最小证据，才能判断是排队、计划还是执行慢。

### B：相邻症状
总时长升高但 execution 稳定、queued 激增。写出容量竞争假设与两个替代解释，并说明为什么不能先优化 SQL。

### C：干扰与约束
一个查询内存接近上限，同时 Connector 出现偶发超时；只允许在 15 分钟测试窗口运行一次。列出取证顺序、停止条件和不应执行的动作。

### D：综合复盘
根据合成案例输出一页诊断报告：范围与基线、证据链、排除项、受控 SQL 实验、结果校验、成功标准、回滚和仍未知事项。

**熟练门槛**：完成至少三个不同变体，包含 C 或 D；三次平均至少 10/12，且最近一次主动说明范围、证据不足、验证和回滚。

## 9. 官方资料与版本锁定

- [Trino documentation](https://trino.io/docs/current/)
- [Query management](https://trino.io/docs/current/admin/properties-query-management.html)
- [Query plan optimizers](https://trino.io/docs/current/admin/properties-optimizer.html)
- [EXPLAIN](https://trino.io/docs/current/sql/explain.html)

来源版本：Trino `current` 文档；检索日期：2025-02-14。发布学习内容时须锁定目标 Trino 版本；计划、内存和 Connector 行为以该版本官方文档及获批运行手册为准。