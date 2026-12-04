# CMP-03：Flink Checkpoint、状态与反压诊断

**适用能力**：以 Checkpoint、state、busy/idle/backpressured 时间、延迟和 source/sink 指标定位流任务退化。  
**后续考核**：[CMP-03](../../scenario-packs/compute-authority-pack.md#cmp-03flink-checkpoint状态与反压)  
**独立练习证据包**：[CMP-03 A/B/C/D 变体](../../practice-packs/compute/CMP-03-flink-checkpoint-state-backpressure-variants.md)  
**前提**：合成 source、测试 sink、可恢复 state。

---

## 1. 系统模型与目标

Flink source 产生记录，经算子与网络传递到 sink。Task 的 busy、idle、backpressured 时间描述其在采样周期中的工作、等待输入和被下游阻塞状态。Checkpoint 将 state 做一致快照；unaligned/aligned 行为、state 大小、存储吞吐及 sink 延迟都会影响完成时间。端到端延迟是业务事件到结果可见的时间，不等同于某个算子 CPU。

学习者需区分四个候选：下游反压、state 持续增长、Checkpoint 对齐慢、外部 sink 慢，并能给出状态恢复方案。

## 2. 证据与排除过程

| 证据 | 解释 | 相邻误判 |
|---|---|---|
| checkpoint duration、alignment、failed count | 快照何处慢、是否稳定 | duration 长不必然是 state 大 |
| state size 与增长率 | 状态是否超出工作负载预期 | 大 state 不必然造成当前反压 |
| busy/idle/backpressured | 算子是否被下游阻塞 | 只看一个 subtask 会漏掉热点 |
| source lag / rate、sink latency/errors | 压力从哪侧进入或流出 | lag 高也可能是上游突发 |
| end-to-end latency | 用户影响与验证结果 | 不能定位到具体算子 |

对齐同一窗口和相同 subtask。若上游 backpressured 高、下游 busy 高且 sink latency 上升，外部 sink 或下游限速比 state 假设更强。若 state size 持续增长、checkpoint duration 随之增长而流量稳定，检查 TTL、key cardinality 和保留语义。若只有 alignment 慢，检查屏障被慢通道阻塞，而非盲目扩大并行度。

## 3. 安全与受控变更

禁止删除 state，也禁止未经证据把所有并行度调高。先创建可恢复 savepoint/checkpoint，记录恢复步骤和测试窗口。每轮只改变一个被证据支持的因素，例如测试 sink 吞吐、状态 TTL（需保留业务语义）、或一个热点算子并行度。

成功标准可为：连续 30 分钟 checkpoint 成功率 100%，P95 duration 回到基线范围，端到端延迟下降且无重复/丢失断言失败。停止条件：checkpoint 连续失败、state 无法恢复、sink 错误增加或语义验证失败。回滚恢复原配置并从批准 checkpoint 恢复。

## 4. 完整合成案例

`payments-window` 延迟由 12 秒升至 95 秒。窗口内 source rate 不变；sink 写入耗时从 30 ms 升至 2.8 s，sink 侧错误重试增加。上游 busy 22%、backpressured 71%，sink busy 94%。state 维持 18 GiB；Checkpoint 由 42 秒升至 130 秒，其中 alignment 9 秒。

**推理**：state 平稳且 alignment 不主导，不能称为状态膨胀。下游 sink 忙和写入变慢解释上游反压、端到端延迟及 checkpoint 变长。

**验证**：保留 state 后，在测试 sink 仅提高已获批的写入吞吐/批量参数；30 分钟比较 sink latency、上游 backpressure、checkpoint 与一致性计数。若失败重试、重复计数或 checkpoint 失败变多，停止，恢复 sink 参数并从最近 checkpoint 验证恢复。

## 5. 常见错误

1. 只看 backpressure 红色指标，不追踪具体下游。
2. 把 checkpoint 慢直接解释成 state 大。
3. 用删除 state 换取短期速度，破坏恢复与语义。
4. 没有验证窗口就宣布已恢复。

## 6. 渐进练习与变体

- **A**：说明 busy、idle、backpressured 三者各回答什么问题。
- **B**：state 从 6 到 24 GiB，流量稳定但 sink 正常。列出状态增长假设和证据计划。
- **C**：checkpoint 慢、一个通道 idle 且外部 sink 偶发超时。限定单变量，写出候选排序与恢复策略。
- **D**：输出一次含范围、指标时间对齐、受控更改、验证窗口、停止和回滚的复盘。

## 7. 官方资料与版本锁定

- [Flink monitoring and metrics](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/metrics/)
- [Flink checkpointing](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/state/checkpoints/)
- [Flink back pressure monitoring](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/monitoring/back_pressure/)

锁定 Flink 版本、state backend、checkpoint 配置、指标名称和检索日期；升级后重新验证指标语义、恢复步骤与阈值。