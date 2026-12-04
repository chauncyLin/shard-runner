# CMP-02 Spark AQE 与 Join 优化：可执行变体练习包

> 所有 SQL、表、指标和成本均为合成的 `lab-aqe` 环境数据。每轮只披露被请求证据；固定输入快照、并发和资源规格，禁止把结果外推到生产。

## 变体 A：AQE 合并分区是否有收益
### 初始背景
`lab_sales_fact_v42` 与 `lab_region_dim_v42` 的同一 SQL，10 次基线中位数 426 s；每次 8 Executor、无缓存、并发 1。
### 第一轮可提供证据
```text
baseline plan: SortMergeJoin; Exchange hashpartitioning(region_id, 1600)
input: fact 180 GiB, dim 86 MiB; shuffle write 192 GiB
1600 tasks: median input 118 MiB, task median 1.7 s; scheduler delay 94 s
spark.sql.adaptive.enabled=false
```
### 必须追问的证据
请求优化前后 `EXPLAIN FORMATTED`、实际分区数、总时长、Shuffle read/write、Executor peak memory 和结果校验。不能仅看任务数认定 AQE 有益。
### 参考判断与计划
小任务调度开销是候选。只启用 AQE，其他参数不变；成功为中位时长下降 15%、结果行数/校验和一致、Shuffle 不增超 5%、峰值内存不超 75%。若时长恶化 10% 或内存超线，恢复 `adaptive.enabled=false`。

## 变体 B：广播 Join 的边界
### 初始背景
有人建议把广播阈值调到 1 GiB。
### 第一轮可提供证据
```text
dim parquet compressed 220 MiB; executor deserialize estimate 790 MiB
8 executors: memory peak 5.9/8 GiB; baseline SortMergeJoin 388 s, shuffle 174 GiB
EXPLAIN: BroadcastHashJoin appears only with /*+ BROADCAST(dim) */
result digest baseline: 4e9a...; dim has 4.8M rows
```
### 干扰与必须追问
“220 MiB”是压缩文件大小，不能等同广播内存。必须请求实际序列化大小、所有 Executor overhead、广播构建时长及计划运行记录。
### 参考判断
广播有减少 Shuffle 的潜在收益，也存在内存边界风险。不能先提高全局阈值。
### 受控计划
单次测试 SQL 使用局部 hint，保持 AQE 与分区关闭；比较计划、时长、Shuffle、峰值内存和 digest。任一 Executor 内存超 80%、广播超 90 s 或结果不一致即停止，移除 hint。

## 变体 C：倾斜分区与多变量陷阱
### 初始背景
AQE 已启用，作业 P95 从 410 s 增至 650 s。
### 证据
```text
adaptive plan: 480 coalesced partitions; skew join optimization=false
partition P99 3.9 GiB, median 210 MiB; 3 tasks each > 420 s
shuffle 198 GiB; CPU median 47%; input snapshot and 8 executors unchanged
```
### 约束、判断与验证
不得同时改广播、分区数和 skew 参数。先请求热点 key/记录数与 AQE 最终计划；证据支持数据偏斜，不支持“CPU 不够”。仅启用 skew join 处理，成功为最大 task 降 35%、结果 digest 一致、Shuffle 增加不超 15%。失败或 P99 内存超 75% 即恢复该单项。

## 变体 D：收益评审
### 任务
对候选“开启 AQE + 广播阈值 1 GiB + 400 分区”做评审。给出不可变条件、一次只改哪个变量、成本口径、成功阈值、停止与回退。现有证据：dim 解压 1.4 GiB，Executor overhead 1 GiB，基线 12 次 P50 402 s/P95 436 s。
### 评分参考
合格答案拒绝同时改三项，先验证 AQE 或局部广播，并将数据规模、内存、结果一致性和成本纳入判断。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 无相同工作负载基线 | A |
| 将压缩大小当广播内存 | B |
| 同时修改多个变量 | C |
| 缺少成本或回退配置 | D |
