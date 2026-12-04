# COM-09 组件监控、可行动告警与恢复验证：可执行变体练习包

> 指标、规则、通知与 runbook 均为虚构非生产材料。引导者按轮提供。仅可测试隔离通知链路，禁止触发生产呼叫、短信、工单或升级流程。

## 变体 A：静态阈值噪声
### 初始背景
Kafka 测试告警“consumer lag > 10,000”每天夜间触发 40 次，但业务无延误。
### 第一轮可提供证据
```text
nightly load: lag rises 0→80k then returns 0 within 6m
business freshness SLO=15m; consumer lag slope becomes negative after 2m
alert has no for-duration, labels, routing or runbook
ISR=healthy; produce/consume errors=0
```
### 所需下一证据
topic/group/partition 范围、正常基线、消费速率、业务时效、维护窗口与真实影响样本。单个 lag 值不是可行动事故。
### 参考判断
规则未结合持续时间、趋势和业务目标，产生噪声；复制健康不等于所有消费风险已排除。
### 受控计划
在模拟数据源调整一条规则，加入范围、持续窗口和业务时效条件。验证触发、去重、路由、确认、恢复和规则移除；漏报、误路由或影响生产通知即停止并恢复规则。

## 变体 B：症状、饱和、风险应关联
### 初始背景
Trino P95 告警触发，runbook 只写“检查 CPU”。
### 第一轮可提供证据
```text
query P95 12s (SLO 5s) for 12m; error rate baseline
workers CPU 43%; queued P95 180s; resource group queued=29
one connector read P95 normal; no correlated CPU alert
```
### 干扰信息
某个 Worker 在一分钟内 CPU 91%。
### 参考判断
用户症状与排队风险相关，CPU 不是主导证据。规则和 runbook 应关联 P95、queue、资源组范围与连接器/错误信号。
### 合格方案
在隔离告警平台用合成序列验证根因指向、标签、抑制、责任路由和恢复阈值；通知内容须含时间窗、范围、图表和只读采证步骤。任何无关组被路由或恢复未闭环即撤销测试规则。

## 变体 C：恢复条件缺失
### 初始背景
Elasticsearch Yellow 告警已确认，但规则在 cluster Green 后立即关闭。
### 第一轮可提供证据
```text
Green sustained 30s; replica count recovered
allocation history shows two flaps in last 10m; disk watermark remains 88%
snapshot last success 26h ago; no recovery verification task
```
### 必须追问的证据
主/副分片范围、磁盘趋势、分配原因、快照状态、恢复后搜索/写入样本和维护事件。Green 单点不应自动代表风险完全消除。
### 参考判断与安全计划
需要持续恢复窗口和健康证据闭环：在测试集群以一条规则要求 Green 持续、分片完整、磁盘回落或工单明确接受风险，并附恢复验证任务。恢复条件不满足、告警风暴或路由错误即回退规则。

## 变体 D：端到端演练
### 任务与评分参考
为一个组件写告警卡：业务影响、指标/公式、基线、阈值/持续时间、范围标签、严重度、抑制去重、路由、runbook、触发与恢复测试、规则移除。高分答案将指标转换为明确行动，并保留非生产验证证据。

## 复训分配
| 薄弱表现 | 下次变体 |
|---|---|
| 使用孤立阈值 | A |
| 只盯资源指标 | B |
| 无恢复验证 | C |
| 路由/runbook/回退不完整 | D |