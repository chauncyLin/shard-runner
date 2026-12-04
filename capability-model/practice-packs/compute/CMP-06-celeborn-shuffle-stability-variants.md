# CMP-06 Celeborn Shuffle 稳定性：可执行变体练习包

> 仅使用合成 Spark 作业与批准的 `celeborn-lab` Worker 指标。每轮按需出示证据；禁止清空 Worker 磁盘或绕过容量保护。

## 变体 A：热点分区与稳定性
### 初始背景
`lab-shuffle-r51` 成功率由 100% 降至 92%，写入 P95 从 72 ms 升至 590 ms。
### 第一轮可提供证据
```text
partition bytes: median 182 MiB, P99 241 MiB, partition 73 = 4.7 GiB
worker w-1 write P95 610 ms, disk used 58%, iowait 31%
worker w-2/w-3 write P95 76/81 ms, disk used 52/55%
retries: partition 73 = 18; other partitions = 0
```
### 必须追问与判断
请求 partition 73 的 key/记录分布、Worker 放置、写入限速和读 P95。单 Worker 慢与单分区大支持热点，不支持“磁盘已满”。
### 受控计划
固定测试输入与 Worker，单独对热点 key 做 salting。成功为成功率 100%、写 P95 小于 150 ms、任一 Worker 磁盘低于 70%；失败、重试增加或使用率达 70% 即停止，恢复原作业参数并清理输出。

## 变体 B：容量保护触发
### 初始背景
有人建议清空 `w-2` 的目录来恢复写入。
### 证据
```text
w-2 capacity 2.0 TiB; used 1.78 TiB (89%); protection threshold 85%
log: reserve-space rejection; client retry 42
partition distribution median 204 MiB/P99 280 MiB; write P95 all workers 96 ms
```
### 干扰与必须追问
读延迟正常不代表可忽略容量。必须请求测试数据保留期、可删除 run ID 清单、其他 Worker 余量与容量告警历史。
### 参考判断与安全计划
直接清盘不合格。容量保护正在工作。只删除已登记的 `cmp06-r52` 测试输出或将**测试作业**限流至批准预算，逐项验证 used <80%、成功率/写 P95 不恶化。清理清单不完整或容量未降即停止，不触碰未知文件。

## 变体 C：速率过高还是网络问题
### 初始背景
写入错误出现于测试压测窗口。
### 证据
```text
client rate 3.2 GiB/min (limit 2.0 GiB/min); throttled responses 318
w-1..w-3 disk 48-55%, write P95 88-112 ms
network retransmit 0.02%; partition distribution balanced
```
### 必须追问、判断与验证
请求限速策略、压测 run ID、每 Worker 入站速率与失败分类。限速证据比网络问题更强。仅把该 run 降至 1.8 GiB/min；连续三轮成功率 100%、无 throttled response、磁盘阈值内即通过。不得取消全局限速；失败时恢复原压测配置。

## 变体 D：变更评审
### 任务
针对“提高限速并清空最满磁盘”列出拒绝理由、最小证据、单变量方案和三项成功指标。
### 评分参考
合格答案连接分区、速率、Worker 磁盘、失败/重试；同时验证成功率、延迟和容量保护。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 未检查分区分布 | A |
| 建议清空磁盘 | B |
| 忽略限速信号 | C |
| 仅以吞吐判成功 | D |
