# CMP-07 Alluxio 计算缓存收益：可执行变体练习包

> 所有路径、挂载、UFS 和作业数据为 `lab-cache` 合成资源。只允许测试 mount；每轮按请求给证据，禁止修改生产映射。

## 变体 A：热数据缓存收益
### 初始背景
同一 80 GiB 维表由 6 个测试作业重复读取；目标是降低端到端耗时。
### 第一轮可提供证据
```text
mount: /lab/cache/dim -> s3://synthetic-lab/dim-v7
baseline 6 runs: job median 284 s; UFS read 480 GiB; cache hit 0%
after warm-up: cache hit 91%; UFS read 52 GiB; job median 196 s
working set 80 GiB; cache capacity 256 GiB; input/checksum identical
```
### 必须追问与判断
请求冷启动成本、每 run 延迟、eviction、挂载解析和是否有其他瓶颈。此处命中、UFS 与端到端三类信号同向，支持收益，但不应泛化到所有作业。
### 验证、停止与回滚
保留 run `cmp07-a-01`，先测冷基线、再暖读、最后禁用该测试路径缓存后复测。成功为暖读中位数下降至少 20%、结果校验一致、驱逐低于 2%。UFS 错误、缓存使用超 75% 或结果不同即停止，撤销测试缓存指令并验证冷基线回归。

## 变体 B：高命中但不快
### 初始背景
报告显示 97% hit rate，作业却由 410 s 变为 405 s。
### 证据
```text
UFS read 310 -> 9 GiB; scan stage 44 -> 6 s
job stages: shuffle/aggregation 320 -> 321 s; cache capacity 64%, eviction 0
plan unchanged; input snapshot identical
```
### 干扰与必须追问
不能以“命中率高”宣布成功。请求 stage 时间线、CPU/Shuffle、热数据重用频次和基线方差。
### 参考判断与计划
缓存减少 UFS 读取，但端到端受 Shuffle/聚合主导。保持测试 mount，不扩大缓存；可做一次只读计划/分区诊断。若试验导致 eviction >5% 或总时长恶化 10%，恢复缓存指令并保留结果。

## 变体 C：工作集超过容量
### 初始背景
夜间测试的 miss 和 UFS 读取暴涨。
### 证据
```text
working set 410 GiB; cache capacity 256 GiB
hit rate 48%; eviction 19,400/h; UFS read 690 GiB; job P95 690 s
mount mapping correct; six inputs each read once
```
### 必须追问、判断与验证
请求访问重用图、缓存淘汰策略和容量预算。一次性大工作集不适合简单预热。仅把缓存策略在测试作业限定为高重用 70 GiB 子集，比较 hit、UFS、端到端；容量超 75%或 eviction 上升即恢复原策略，不扩容或改生产 mount。

## 变体 D：收益报告审阅
### 任务
审阅“命中率提升 40%，因此全部数据应缓存”。列出反例、最小对照、业务指标、停止与回退。
### 评分参考
高分答案同时报告热数据、命中/驱逐、UFS、端到端和测试挂载恢复后的行为。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 只以 hit rate 判断 | B |
| 未限定测试挂载 | A |
| 忽略工作集与驱逐 | C |
| 无冷/暖/回退对照 | D |
