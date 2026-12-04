# STO-04 小文件治理与收益量化：可执行变体练习包

> 引导者只给当前回合证据，所有路径和数据均为合成。只处理获批 `/sandbox` 单一分区；源数据在完整性验证前不得删除，禁止跨路径批量处理。

## 变体 A：合并的收益候选
### 初始背景
`/sandbox/events/dt=2025-01-15` 有大量小文件，拟进行分区合并预演。
### 首轮合成证据
```text
$ hdfs dfs -count -q /sandbox/events/dt=2025-01-15
FILE_COUNT=120000; CONTENT_SIZE=9.6GiB; mean=80KiB
same read job: duration=18m; NameNode RPC p95=95ms
output format=parquet; downstream reads by partition, not filename
```
### 干扰或证据约束
压缩率未提供，且不能以文件数本身推断业务收益。
### 必须请求的下一证据
请求相同作业参数、行数/校验基线、分区/排序语义、源清单、测试输出位置和重建输入。
### 参考判断
证据支持在限定分区比较合并；还未证明收益或可安全删除源文件。
### 安全受控计划
保持格式、过滤和数据范围，仅对该分区写到新测试输出；不覆盖源路径。
### 验证、停止与回滚
验证行数/哈希、代表性读取、文件数/作业时长/RPC 同口径比较。任何完整性差异、读取失败或作业 >18m 即停止；撤销测试输出引用并保留源清单。

## 变体 B：文件数减少但业务未改善
### 初始背景
预演后文件数下降 85%，负责人要求推广。
### 首轮合成证据
```text
before files=80,000 mean=64KiB; after files=12,000 mean=430KiB
same query duration: 9m02s -> 9m14s
NameNode RPC p95: 48ms -> 47ms
query plan: 93% time in remote UDF service; row count matched
```
### 干扰或证据约束
文件数下降是事实，但不能代替目标作业收益；UDF 指标可能才是主要等待。
### 必须请求的下一证据
请求列举/打开文件时间、NameNode GC、UDF 延迟、另一代表作业，以及输出格式/分区是否一致。
### 参考判断
完整性通过但业务收益未成立，且可能被 UDF 瓶颈掩盖。不得用“85%”推广或宣称性能改善。
### 安全受控计划
保留该测试分区，仅用一个不含远程 UDF 的同口径读取验证元数据/启动收益；不扩大治理范围。
### 验证、停止与回滚
验证新的读取能显示预期收益且完整性持续一致；若仍无收益或下游不兼容即停止。取消测试输出引用，源数据和原读取路径保持不变。

## 变体 C：文件名依赖与一天保留约束
### 初始背景
一个测试分区可预演，下游按文件名增量消费，源数据只允许保留一天。
### 首轮合成证据
```text
input files=30,000; downstream checkpoint records filenames
consumer lag=0; replay from manifest supported=true
row baseline=18,450,021; checksum manifest=available
retention policy: source expires at T+24h; approval scope=one partition
```
### 干扰或证据约束
“支持 manifest replay”未证明已演练；一天后不可依赖源文件做回退。
### 必须请求的下一证据
请求下游兼容确认、manifest 重放演练、合并前后键级/行数校验、输出保留与责任人。
### 参考判断
可尝试，但回退必须依靠可验证 manifest/重建输入，而非假定源文件仍在；先验证下游读取语义。
### 安全受控计划
新建版本化输出，保持源分区只读；让测试消费者从 manifest 重放单批并核对键、行数和水位。
### 验证、停止与回滚
验证消费者结果一致、读取成功、重放可用。任何文件名解析失败、校验差异或范围越界即停止；恢复消费者到原路径，撤销新输出引用，保留 manifest。

## 变体 D：Compaction 与删除决策复盘
### 初始背景
表格式测试表持续产生小文件，团队将普通合并与 Compaction 结果混在一起。
### 首轮合成证据
```text
/sandbox/table: files=42k -> 7k after compaction
query p95=3.4s -> 2.1s; write throughput=31k -> 19k rows/s
snapshot count=36; retention=7d; validation row count=matched
proposal: delete source staging immediately
```
### 干扰或证据约束
读取改善不消除写入代价与快照/保留风险；“source staging”是否可删尚未关联重建和审计要求。
### 必须请求的下一证据
请求同版本表语义、写入预算、快照恢复测试、staging 依赖清单、原始输出与批准保留期。
### 参考判断
Compaction 可能改善读性能，但应量化写代价并确认恢复链路；不能把普通文件合并的删除规则直接套到表格式数据。
### 安全受控计划
冻结删除提案，在同一合成工作负载下单变量比较 compaction 策略，并执行快照读取/恢复演练。
### 验证、停止与回滚
成功：p95 改善、吞吐在预算内、快照恢复及一致性通过。写吞吐低于 25k、快照读取失败或保留未获批即停止；恢复原策略/输出引用，保留 staging。

## 复训分配
| 薄弱表现 | 分配 |
|---|---|
| 只看文件数 | B |
| 未先做完整性/源清单 | A |
| 未处理下游文件名与保留 | C |
| 忽略表语义、写代价或恢复 | D |