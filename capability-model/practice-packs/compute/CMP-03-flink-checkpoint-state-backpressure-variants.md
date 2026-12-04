# CMP-03 Flink Checkpoint、状态与反压：可执行变体练习包

> 所有 source、sink、state 与指标均来自 `lab-flink` 合成作业。引导者按请求分轮提供证据；保留 checkpoint/savepoint，禁止删除 state 或全量提高并行度。

## 变体 A：下游反压候选
### 初始背景
`lab-payment-window-r31` 的端到端 P95 延迟由 7 s 升至 94 s，source 速率未变。
### 第一轮可提供证据
```text
operator                  busy  backpressured idle
map                       41%   54%           5%
sink-http                 88%    2%          10%
source rate 9,900/s; sink ack P95 1,840 ms (baseline 110 ms)
checkpoint duration 19 s, alignment 0.4 s, state 6.2 GiB stable
```
### 必须追问与判断
请求 sink 错误/重试、下游服务测试延迟和 checkpoint 失败数。map 被阻塞、sink 忙和 ack 变慢支持外部 sink 退化；稳定 state 与短对齐不支持 state 膨胀或对齐慢。
### 受控计划
在测试 sink 将并发连接 4 改为 6，其他不变。连续 15 分钟 P95 小于 20 s、checkpoint 成功率 100% 才通过；错误率超 0.5% 或 checkpoint 超 45 s 即停止，恢复 4 并从最近 checkpoint 验证恢复。

## 变体 B：状态增长候选
### 初始背景
作业未报错，但 checkpoint 逐小时变慢。
### 证据
```text
state: 8.1 -> 13.7 -> 21.4 GiB / 3h; keys: 12.0M -> 30.6M
checkpoint: 42 -> 96 -> 181 s; alignment 1.1-1.4 s
busy 52%, backpressured 8%, sink ack P95 96 ms
TTL config: absent; watermark lag P95 14 min
```
### 干扰与必须追问
磁盘使用 68% 不是 state 增长原因。请求状态按算子分布、事件时间/Watermark、key 基数和业务保留契约。
### 参考判断与安全计划
证据支持未受控 key/state 增长，不能直接删除 state。仅在副本作业按批准的 24h 保留契约设置 TTL；以 savepoint 启动。成功为状态斜率趋平、checkpoint 小于 90 s、结果与基准一致；迟到丢失上升或 checkpoint 失败即停止并从 savepoint 恢复原 TTL。

## 变体 C：Checkpoint 对齐慢与证据不足
### 初始背景
某人建议切换 unaligned checkpoint。
### 证据
```text
checkpoint duration P95 212 s; alignment P95 176 s
upstream source busy 76%, downstream aggregate backpressured 63%
state stable 4.9 GiB; sink ack P95 130 ms; checkpoint failures 0
```
### 必须追问、判断与验证
必须请求 barrier 流向、各边反压、checkpoint 存储吞吐及恢复时间。高对齐和链路反压是候选，不能只因总时长切换模式。仅在克隆作业切换 unaligned，比较完成时长、state snapshot 大小、恢复时间和延迟；快照增量超 30% 或恢复超 10 分钟即停止并恢复原模式。

## 变体 D：事件复盘
### 任务
11:00 sink P95 上升；11:06 backpressure 上升；11:12 checkpoint 失败；11:20 state 仍稳定。输出证据表、未知项、优先采证、受控动作、checkpoint 恢复步骤及停止线。
### 评分参考
高分答案先验证 sink/重试与反压链路，不把 checkpoint 失败直接等同 state 问题；明确 run ID 和 savepoint 路径。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 混淆 sink 慢与 state 增长 | A 或 B |
| 直接删 state 或全调并行度 | B |
| 仅按 checkpoint 总时长改模式 | C |
| 无恢复策略 | D |
