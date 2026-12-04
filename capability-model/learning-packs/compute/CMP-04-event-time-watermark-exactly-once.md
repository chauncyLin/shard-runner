# CMP-04：事件时间、Watermark 与 Exactly-Once 验证

**适用能力**：用事件时间、乱序、Watermark、checkpoint 与 sink 结果验证迟到、重复及恢复语义。  
**后续考核**：[CMP-04](../../scenario-packs/compute-authority-pack.md#cmp-04精确一次与-watermark)  
**独立练习证据包**：[CMP-04 A/B/C/D 变体](../../practice-packs/compute/CMP-04-event-time-watermark-exactly-once-variants.md)  
**前提**：合成 topic 和测试 sink。

---

## 1. 系统模型、术语与目标

事件时间是业务事件发生时间；处理时间是系统处理时刻。Watermark 表示系统对事件时间进度的估计，不会消除乱序。窗口在 Watermark 通过结束边界时触发；允许迟到和侧输出决定迟到记录怎样处理。Exactly-once 是 source、Flink state/checkpoint 与支持事务或幂等写入的 sink 共同达成的端到端性质，不能仅凭一个开关声明。

目标：定义业务可接受迟到边界，验证正常、迟到、重复和故障恢复下的结果一致性。

## 2. 证据解释与推理

| 证据 | 用途 | 不能直接推出 |
|---|---|---|
| event timestamp 与到达时间分布 | 量化乱序与迟到 | Watermark 值一定合适 |
| Watermark 策略、idle source 设置 | 解释窗口何时推进 | sink 一致性 |
| checkpoint 状态与完成记录 | 确认可恢复边界 | 外部写入没有重复 |
| sink 事务/幂等配置与结果 | 验证提交语义 | 所有业务键唯一 |
| duplicate/late-event 记录 | 验证业务处理结果 | 上游永远不会重放 |

先明确窗口、key、迟到容忍和业务定义。例如支付汇总可接受 10 分钟迟到但不可重复计费。若迟到来自分区空闲而 Watermark 不推进，检查 idle source；若重复仅在故障后出现，检查 sink 事务或去重键。不能把“Watermark 设为 5 分钟”当结论。

## 3. 安全、验证与回滚

只在合成 topic、测试 consumer group 与测试 sink 上验证，禁止生产 topic 实验。测试前创建唯一 run ID、输出命名空间、清理清单和恢复点。定义一致性断言：输入唯一 event ID 集合与最终聚合/明细的对应关系、迟到记录数量、重复数均符合预期。

停止条件：测试数据写入非测试路径、断言失败、清理无法确认或 checkpoint 不可恢复。回滚为停止测试作业、删除带 run ID 的测试输出、恢复测试配置；保留证据而非清除生产数据。

## 4. 完整合成案例

测试 topic 的订单窗口为 10 分钟。1000 个唯一订单中，930 个按时到达，50 个晚 3 分钟，15 个晚 12 分钟，5 个在一次失败恢复后重放。Watermark 为有界乱序 5 分钟，允许迟到 5 分钟；测试 sink 使用 checkpoint 协调的事务写入。

预期：930+50 进入主窗口；15 条进入 late side output；恢复后 5 个 event ID 在最终 sink 中恰好一次。故障注入发生在 checkpoint 完成后、sink 提交前。若最终有 1000 条主窗口记录或 5 条重复，不能宣称 exactly-once。

**验证步骤**：对比输入 event ID、主输出、late 输出与 sink commit 记录；恢复后再跑一个 checkpoint；清理该 run ID 的 topic/输出。成功后仍需记录业务为什么接受 5 分钟而非更长迟到。

## 5. 常见错误

- 将 processing time 当成 event time。
- 用单一 Watermark 设定替代乱序分布证据。
- 只看 checkpoint 成功就声称端到端 exactly-once。
- 不测试恢复路径、重复和迟到边界。

## 6. 渐进练习与变体

- **A**：解释乱序、迟到、重复的区别和各自对结果的影响。
- **B**：Watermark 停滞但输入分区无新消息。提出 idle source 假设与验证证据。
- **C**：业务要求不得重复且允许 2 分钟迟到，sink 只能幂等。设计测试断言、清理、停止和回滚。
- **D**：评审“开启 exactly-once 即可”提案，补充端到端证据、恢复测试与业务边界。

## 7. 官方资料与版本锁定

- [Flink event time and watermarks](https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/)
- [Flink fault tolerance and checkpointing](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/state/checkpoints/)
- [Flink connectors](https://nightlies.apache.org/flink/flink-docs-stable/docs/connectors/)

锁定 Flink、source/sink connector 版本和检索日期。Connector 或 sink 事务语义变更后，必须重新运行故障恢复和一致性断言。