# COM-02 Kafka 积压、ISR 与 Rebalance：可执行变体练习包

> 所有 topic、offset、broker 名称和日志均为虚构非生产证据。引导者按请求逐轮提供；禁止删除 topic、跳 offset、未经范围确认地重分配分区。

## 变体 A：热点分区积压
### 初始背景
测试 topic `orders.sandbox` 的 group `billing-lab` lag 从 0 升到 1,240,000。
### 第一轮可提供证据
```text
10:00–10:15 produce 12k msg/s; consume 9k msg/s
partition 7: lag 1,110,000, consumer=c-2; other 11 partitions lag <12,000
ISR: all partitions 3/3; under-replicated=0
c-2 application p95 handling: 1.8s (baseline 120ms)
```
### 所需下一证据
partition 7 的 key 分布和生产速率、c-2 错误/GC/下游依赖、分区分配事件、消费者实例资源与正常日基线。不能因“lag 高”立即加消费者，分区数限制并行度。
### 参考判断
复制健康，且 lag 集中单分区，支持热 key、分区不均或该消费者处理受阻；仍需区分应用与下游依赖。
### 受控计划
在合成 topic 回放样本，单变量比较 key 打散或受限处理逻辑。验证每分区 lag 斜率、处理正确数、重复率和 ISR；错误、重复处理或 ISR 下降即停止，恢复原消费者/测试 topic 配置。

## 变体 B：Rebalance 是症状
### 初始背景
lag 间歇尖峰，报告称“Kafka Rebalance 导致故障”。
### 第一轮可提供证据
```text
consumer log: 10:03,10:07,10:11 Revoking previously assigned partitions
coordinator: member c-3 heartbeat timeout, session.timeout=45s
c-3 JVM GC pause: 58s, 51s, 63s
lag 在每次重分配后增长 4–6 分钟；ISR 3/3
```
### 干扰信息
10:08 有一个 broker 网络重传计数轻微增加。
### 参考判断
重平衡真实发生，但心跳超时与长 GC 是更强候选；轻微网络重传不能替代同窗因果证据。不得盲调 session timeout 掩盖暂停。
### 合格方案
先在单一合成消费者保存原参数，采集 heap/GC、处理批量和心跳间隔；只调整一个已批准的测试变量并观察两个完整 rebalance 周期。处理错误、lag 加速或成员不稳定即回退参数。

## 变体 C：ISR 风险优先
### 初始背景
消费 lag 小，但测试 topic 出现 under-replicated partitions。
### 第一轮可提供证据
```text
partition 2: leader broker-1, ISR [1,2], replicas [1,2,3]
broker-3 disk usage 93%, fetcher lag rising; controller log: replica fetch timeout
produce/consume rates stable; min.insync.replicas=2
```
### 必须追问的证据
broker-3 磁盘/网络趋势、partition 2 业务范围、acks 与写入错误、其他 topic 副本状态、维护/节点事件。禁止为“恢复绿色”降低 min.insync.replicas 或删除数据。
### 参考判断与安全计划
这是复制耐久风险而非消费性能问题。只读确认后，在批准的沙盒节点复现容量/网络修复路径，验证 ISR 回到 3、写入确认和消费者正确性。任何副本进一步减少、写入错误或目标不明确即停止，按原节点/配置恢复。

## 变体 D：综合处置审查
### 背景
11:00 生产突增；11:03 c-3 GC；11:05 partition 7 lag；11:09 broker-3 ISR 脱落；11:12 有人建议重启所有 broker。
### 评分参考
输出影响拆分、lag/ISR 两条证据线、未知项、优先采证、禁止操作和单变量沙盒验证。高分答案优先保护 ISR，拒绝全体重启，且把 Rebalance 视为待解释事件。

## 复训分配
| 薄弱表现 | 下次变体 |
|---|---|
| 不会按分区拆 lag | A |
| 将 Rebalance 当根因 | B |
| 忽略 ISR 耐久风险 | C |
| 没有停止/回退 | D |