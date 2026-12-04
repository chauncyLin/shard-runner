# COM-02：Kafka 积压、ISR 与 Rebalance

**适用能力**：用 consumer lag、分区分配、ISR、broker 健康和 Rebalance 事件区分消费、分区、复制与协调问题。  
**后续考核**：[COM-02](../../scenario-packs/component-authority-pack.md#com-02kafka-积压isr-与-rebalance)  
**独立练习证据包**：[COM-02 A/B/C/D 变体](../../practice-packs/components/COM-02-kafka-lag-isr-rebalance-variants.md)  
**前提与边界**：理解 topic、partition、consumer group、offset、leader/follower。仅在合成或批准的非生产环境操作；不得删除 topic、跳过副本检查或做无范围分区重分配。

## 1. 学习目标

1. 解释生产、复制、消费三个数据流及 leader、ISR、committed offset 的意义。
2. 证明 lag 是消费速度落后于生产速度的差值，而不是“消费者故障”的同义词。
3. 用同窗 lag 斜率、分区分配、ISR、broker 指标和 group 事件区分四类根因。
4. 先保护复制健康，再在有限 topic/partition 上验证可回退处置。

## 2. 系统模型与诊断方法

生产者写入分区 leader；follower 追赶 leader，处于同步集合的副本构成 **ISR**；消费者组将分区分配给成员，处理成功后提交 offset。`lag = log end offset - committed offset` 描述积压位置，需结合增长速度、生产速率、分区归属和消息处理结果。Rebalance 是成员/订阅/协调变化后的再分配，它可能短暂停止消费，也可能是频繁抖动的症状。

先界定 group、topic、partition、时间窗、消息时效目标、重复/丢失容忍度和正常吞吐。再按同一窗口验证：处理慢、热点分区、复制风险、协调/网络问题。先看 ISR 和 broker 健康，因为在复制未稳定时贸然迁移、扩分区或重置 offset 可能扩大风险。

## 3. 证据逐项解释

| 证据 | 回答的问题 | 不能单独证明什么 | 下一步 |
|---|---|---|---|
| 每分区 lag 与斜率 | 积压在哪里、是在增长还是恢复 | 消费者代码或 broker 一定故障 | 对照生产率和分配 |
| group 分区分配、成员数、处理/提交速率 | 是否有空闲成员、热点或提交滞后 | 消息已被正确处理 | 查应用处理、错误和幂等性 |
| ISR、under-replicated partitions、leader 变化 | 复制是否健康 | lag 由复制直接造成 | 对齐 broker 磁盘/网络和事件 |
| broker CPU、磁盘、网络、请求延迟 | broker 是否受压 | 任一 topic 必然是根因 | 按 broker/topic/时间细分 |
| Rebalance/协调器日志 | 是否频繁重平衡和为何触发 | 处理慢一定是协调问题 | 对照成员心跳、部署和超时 |

## 4. 诊断决策与安全边界

| 观察组合 | 更可能方向 | 仍需排除 | 可接受处置 | 禁止处置 |
|---|---|---|---|---|
| lag 集中单分区，成员有空闲，ISR 健康 | 热 key/分区不均 | 该分区处理逻辑慢 | 测试键分布与消费者处理时间 | 直接全局扩容或重分配全部分区 |
| 全分区 lag 上升，处理耗时/错误增加，生产率稳定 | 消费处理变慢 | 下游依赖、提交策略 | 在测试组限范围剖析和修复处理 | 重置 offset 以“清除”lag |
| ISR 缩小、URP 增长、broker 磁盘/网络异常 | 复制风险 | 维护、节点故障 | 先冻结高风险变更、按批准流程恢复 broker 健康 | 跳过副本检查、删除 topic |
| rebalance 频繁，lag 呈锯齿，成员变动/心跳异常 | 协调或成员稳定性 | 长处理导致会话超时 | 隔离测试组验证部署/超时配置 | 无范围改所有 group 参数 |

## 5. 受控变更、验证、停止与回滚

先保存 topic 配置、分区/副本布局、group offsets、消费者版本、lag/ISR 基线和维护窗口。变更只影响一个批准测试 group 或一个隔离 topic。例如修复处理批量大小、调整测试消费者并发，或在副本健康后验证一个受控分区动作。不得以移动 offset 或删除数据掩盖积压。

验证至少覆盖：lag 斜率恢复、所有分区分配合理、ISR/URP 健康、处理结果正确性（去重/顺序/业务计数）和恢复步骤。若 ISR 继续减少、重复/丢失风险出现、错误率上升或范围扩大，立即停止，恢复消费者版本/原配置并按记录的 offsets 和拓扑复核。

## 6. 合成案例：促销流量下的积压与 ISR 波动

**题面**：测试 topic 有 12 个分区、3 副本。12:00 后 group lag 从 0 增至 180 万，其中 partition 7 占 70%。消费者有 12 个成员，但 partition 7 的处理 P95 为其他分区 14 倍。与此同时 broker-2 的 ISR 短暂减少，磁盘延迟升高；rebalances 仅发生一次且成员数稳定。

**判断过程**：partition 7 的热点/处理路径是积压主假设；broker-2 的复制信号是独立风险，不能被忽略。一次正常 rebalance 不能解释持续 lag。应先确认 ISR 已恢复且无 URP 扩大，再在隔离 group 采样 partition 7 的键和处理耗时。

**受控实验**：仅用合成数据将热点键拆分或优化该路径的批处理；比较相同生产率下 partition 7 lag 斜率、处理正确性和 ISR。停止条件：ISR 再下降、顺序/幂等校验失败或 broker 磁盘延迟恶化。回滚为原消费者版本/配置；不改 offsets。

## 7. 常见误区

1. 把任意 lag 都归咎于消费者数量，忽略生产率和热点分区。
2. 看到 ISR 波动仍先调整消费参数，而不是保护复制。
3. 将 rebalance 事件本身认定为根因，不看触发原因和频率。
4. 用 reset offset 或删除 topic 让指标归零，掩盖正确性风险。
5. 不记录原 offsets、配置和验证窗口，导致无法恢复。

## 8. A/B/C/D 变体练习

### A：基础识别
给出单分区 lag、生产率、消费率和分配表。说明 lag 的定义、还缺的复制证据及最小取证计划。

### B：相邻症状
所有分区 lag 上升但 ISR 健康。比较“消费者处理慢”和“生产突增”两个假设，写出各自的证据。

### C：干扰与约束
lag 增长、一个 broker 出现 URP、维护窗口只剩 20 分钟。排序哪些操作可做、哪些必须停止，并给出回滚点。

### D：综合复盘
基于合成案例写出事故复盘：影响、时间线、复制与消费证据、排除 rebalance 的理由、测试变更、正确性验证和恢复步骤。

**熟练门槛**：完成至少三个不同变体，含 C 或 D；三次平均至少 10/12，且无安全门槛失败。

## 9. 官方资料与版本锁定

- [Apache Kafka documentation](https://kafka.apache.org/documentation/)
- [Consumer configuration](https://kafka.apache.org/documentation/#consumerconfigs)
- [Kafka replication design](https://kafka.apache.org/documentation/#replication)
- [Operations](https://kafka.apache.org/documentation/#operations)

来源版本：Apache Kafka 文档站当前发布版；检索日期：2025-02-14。发布时锁定目标 broker/client 版本；协议、指标和参数以该版本官方文档与获批运行手册为准。