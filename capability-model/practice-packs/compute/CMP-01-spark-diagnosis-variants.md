# CMP-01 Spark 故障诊断：可执行变体练习包

> 引导者每次只提供初始背景及学习者请求的当轮证据。全部集群、作业、日志和指标均为合成非生产数据；只能在 `lab-compute` 沙盒执行。

## 变体 A：Executor OOM 候选
### 初始背景
合成作业 `lab_orders_rollup_r17`（输入 480 GiB）在 09:22 失败；基线 22 分钟。禁止重启或直接提高全局内存。
### 第一轮可提供证据
```text
EXPLAIN: Exchange hashpartitioning(shop_id, 600)
executor 3: heap 7.7/8 GiB, GC time 58%, exit 137
stderr: java.lang.OutOfMemoryError: Java heap space
600 partitions: P50 790 MiB, P95 910 MiB; task P95 146 s
```
### 干扰与必须追问
Driver heap 为 1.2/4 GiB；不能据此归因 Driver。必须请求同窗口的 memoryOverhead/容器限制、所有 Executor 的 GC、分区记录数与丢失事件。
### 参考判断
OOM 假设较强，但尚不能排除单分区热点或容器 overhead 不足；均匀的当前大小只降低了倾斜可能性。至少以堆使用与 OOM 日志两类证据支持结论。
### 安全受控计划、验证、停止与回滚
复制输入快照到 `lab://cmp01/r17`，只将一个测试 Executor 的 `memoryOverhead` 从 1024 MiB 调为 1536 MiB。比较失败率、GC、P95 task 与 Shuffle bytes；任一容器退出、GC 超 65% 或资源预算超 24 GiB 即停止。恢复原配置并删除 run 输出。

## 变体 B：长尾分区与 FetchFailed
### 初始背景
`lab_click_join_r18` 在 reduce stage 失败，告警中只有 `FetchFailedException`。
### 第一轮可提供证据
```text
plan: SortMergeJoin -> Exchange hashpartitioning(user_key, 400)
399 partitions 38-96 MiB / 32-74 s; partition 217 = 6.8 GiB / 1,884 s
Executor 5: GC 44%, ExecutorLostFailure exit 137 at 10:17:06
shuffle-service-5: 10:17:08 map output app-r18-217 unavailable
```
### 干扰与必须追问
同窗有一条 `Node preempted`，但发生在 Executor 2。必须请求 key 分布、Executor 5 的内存/overhead、map 输出保留策略和其他 Executor 丢失记录。
### 参考判断
Fetch failure 是直接症状；分区 217 的长尾、高 GC 和对应 Executor 丢失支持“倾斜触发内存压力，继而丢失 map 输出”。不能把 preemption 或 fetch error 单独当根因。
### 安全受控计划、验证、停止与回滚
固定输入、600 分区及资源，仅为热点 `user_key` 实施 salt 后两阶段聚合。成功需最大分区小于 1.2 GiB、P95 task 降 30%、成功率 100%，Shuffle 增长不超过 10%。否则停止，恢复 SQL 与配置，清理 `lab://cmp01/r18`。

## 变体 C：Shuffle 服务链路候选
### 初始背景
均匀分区的合成作业在 11:05 出现三次 fetch 失败，无 OOM 栈。
### 第一轮可提供证据
```text
partitions: P50 420 MiB, P99 510 MiB; task P95 88 s
executors: heap peak 4.1/8 GiB, GC 6-11%, no ExecutorLostFailure
shuffle worker sw-02: 11:05:14 read timeout; disk util 97%, await 231 ms
retry: 3 fetch failures / 1,204 reads
```
### 必须追问的证据
请求 Worker 容量/剩余空间、读写延迟时间线、网络错误计数、同一 Worker 的其他测试应用及 shuffle 保留配置。不得建议“加 Executor 内存”。
### 参考判断
目前更支持 Shuffle Worker I/O 或服务链路退化；计划、分区和 Executor 证据不支持 OOM/倾斜。仍需排除网络与容量保护触发。
### 受控计划
只在 `sw-lab-02` 对测试应用将 reduce 拉取并发从 8 降至 4，保持输入和其他变量不变。连续两轮均无 fetch failure、读 P95 小于 80 ms 才通过；磁盘使用超过 75% 或 P95 超 300 ms 即停止，恢复并发值。

## 变体 D：诊断复盘
### 任务
对 `r19` 写出范围、时间线、已知/未知、三个按优先级排序的采证动作、禁止动作、单变量方案及 150 字内汇报。证据为：10:00 新输入上线；10:08 分区 9 为 5.9 GiB；10:14 GC 49%；10:16 Executor 退出；10:17 fetch 失败；10:20 Worker 磁盘 61%。
### 评分参考
高分答案区分倾斜、内存压力、fetch 直接错误和尚未证实的 Worker 影响；保存计划/配置/基线后先验证热点处理。只说“加内存”或“重启”不通过。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 只建议加内存 | B |
| 将 fetch error 当唯一根因 | C |
| 未请求计划或同窗证据 | A |
| 缺少停止、回滚或未知项 | D |
