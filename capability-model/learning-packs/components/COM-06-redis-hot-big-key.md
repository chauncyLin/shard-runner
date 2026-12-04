# COM-06：Redis 热 Key、大 Key、内存与耐久性取舍

**适用能力**：以内存、延迟、命令统计、Key 分布、淘汰与持久化配置区分热 Key 和大 Key，并设计受控验证。  
**后续考核**：[COM-06](../../scenario-packs/component-authority-pack.md#com-06redis-热-key大-key)  
**独立练习证据包**：[COM-06 A/B/C/D 变体](../../practice-packs/components/COM-06-redis-hot-big-key-variants.md)  
**边界**：仅限合成或批准非生产实例。禁止 `FLUSH*`、无范围删除 Key，或为性能忽略复制、AOF/RDB 和数据耐久性。

## 1. 学习目标

1. 解释单线程命令执行、内存管理、过期/淘汰、复制与持久化如何共同影响延迟和数据风险。
2. 区分热 Key（访问频率/竞争集中）与大 Key（单对象大小/操作成本高），知道两者可并存但证据不同。
3. 用 `INFO`、latency、command stats、慢日志、抽样 Key 分布和配置建立证据链。
4. 在测试数据上比较分片、过期策略、数据模型或持久化取舍，并验证正确性与恢复。

## 2. 系统模型与诊断方法

Redis 命令主路径通常串行执行。少量高频 Key 会使单个分片/实例成为热点；单个大型 string/hash/list/set/zset 会增加网络、序列化、删除和过期处理成本。内存高还可能来自数据增长、过期策略不匹配、复制积压或持久化 fork/COW。淘汰策略决定内存压力下什么会被移除，持久化配置决定可恢复数据窗口；两者不能在没有业务 RPO 前提下随意更改。

写清实例/分片、db、Key 模式、时间窗、命令路径、业务正确性与 RPO。先只读采样和统计，再判断是热点、对象过大、内存压力、fork/持久化抖动，还是客户端/网络。`MEMORY USAGE` 或 `SCAN` 的实验必须限范围和速率，避免诊断本身造成负载。

## 3. 证据逐项解释

| 证据 | 能回答 | 不能单独证明 | 下一步 |
|---|---|---|---|
| 内存、fragmentation、evicted/expired、maxmemory | 是否存在内存压力与淘汰 | 哪个 Key 是根因 | 分布/命令/配置对照 |
| 延迟、slowlog、命令统计 | 哪类命令和时间窗异常 | Key 大小或调用方身份 | 查看参数、Key 模式、客户端 |
| Key 大小/类型抽样与访问频率 | 大对象或热点候选 | 全量数据分布 | 用受控采样验证范围 |
| hit/miss、连接、网络/CPU | 缓存路径和实例压力 | 淘汰策略正确 | 与业务请求和基线对齐 |
| AOF/RDB、复制、淘汰配置 | 耐久性和恢复风险 | 改配置能解决延迟 | 先明确 RPO/RTO 与演练 |

## 4. 诊断决策表

| 组合 | 候选方向 | 排除项 | 安全下一步 | 禁止动作 |
|---|---|---|---|---|
| 单 Key/命令访问集中，整体内存正常 | 热 Key/访问倾斜 | 客户端重试、网络 | 测试分片/本地缓存/请求合并 | 无基线扩全局容量 |
| 单对象超大，相关命令慢、网络高 | 大 Key 操作成本 | 热点、持久化 fork | 在测试副本改数据模型/分块 | 无范围 `DEL` |
| evicted 增长、maxmemory 达限 | 内存压力/淘汰 | 过期未执行、数据增长 | 对照 TTL、策略和业务可接受性 | 先改为易丢数据策略 |
| bgsave/AOF rewrite 同窗抖动 | 持久化/COW 影响 | 热 Key、磁盘性能 | 在测试实例比较持久化窗口 | 为降延迟关闭耐久性 |

## 5. 受控变更、验证、停止与回滚

记录版本、拓扑、`maxmemory`/淘汰/持久化/复制配置、Key 模式、命令统计、P50/P95/P99、内存和数据恢复基线。实验只作用于隔离 keyspace：例如改一类测试对象为分块、给批准的测试键添加 TTL、验证局部请求分散。先记录原 TTL、值校验和、配置和恢复路径。

成功包括延迟与内存目标、命中/淘汰行为、读写语义和恢复验证。若出现意外淘汰、数据校验失败、复制落后、持久化失败或实验负载上升，停止并恢复原测试数据/TTL/配置。不得用清空数据库或关闭 AOF/RDB 来“修复”。

## 6. 合成案例：登录缓存 P99 抖动

测试实例内存 68%，没有 eviction。14:00 后 P99 从 8ms 到 420ms；`commandstats` 显示 `HGETALL session:{tenant-a}` 占 73% 调用，慢日志中该 hash 约 9MB。AOF rewrite 未运行，复制正常。另有团队建议把 `maxmemory-policy` 改为 `allkeys-lru`。

证据支持一个既热又大的 hash，而不支持内存淘汰策略是主修复。应先在隔离数据上把会话访问改为只取所需字段或分块，并验证响应内容、P99、网络、内存和副本。变更淘汰策略需要业务容忍丢失和恢复演练，不能作为快捷答案。

## 7. 常见误区

1. 把内存使用率高等同于大 Key，或把单个大 Key等同于热点。
2. 以 `KEYS *`、全量扫描或无节流采样诊断高负载实例。
3. 通过 `FLUSHALL`、无范围删除或缩短未知 TTL 获得“改善”。
4. 不说明淘汰后业务语义与 RPO。
5. 忽略 AOF rewrite、RDB fork 和复制对延迟的影响。

## 8. A/B/C/D 变体练习

### A：基础识别
为“延迟升高、内存 70%”补齐区分热点、大对象和淘汰压力的最小证据。

### B：相邻症状
有 eviction 但慢日志为空。比较内存/TTL 问题、客户端超时重试和持久化抖动。

### C：干扰与约束
一个热大 Key 与 AOF rewrite 同窗出现，且不允许改变耐久性目标。设计两条测试和停止条件。

### D：综合复盘
针对合成案例给出风险评审：证据、候选方案取舍、隔离实验、语义/恢复校验、原配置回滚和未决风险。

**熟练门槛**：至少完成三个不同变体，含 C 或 D；三次平均至少 10/12，且无安全门槛失败。

## 9. 官方资料与版本锁定

- [Redis documentation](https://redis.io/docs/latest/)
- [Redis memory optimization](https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/memory-optimization/)
- [Redis eviction](https://redis.io/docs/latest/develop/reference/eviction/)
- [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)
- [Redis latency monitoring](https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency-monitor/)

来源版本：Redis 最新文档；检索日期：2025-02-14。发布时锁定服务端版本，尤其重新审校持久化、淘汰与集群行为。