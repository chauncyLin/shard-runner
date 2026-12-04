# COM-03 ClickHouse/Doris 性能、数据布局与副本健康：可执行变体练习包

> 证据均来自虚构测试集群。每轮只释放请求材料；产品术语不可混用。不得直接改生产表结构、删除分区或忽略副本健康。

## 变体 A：分区裁剪缺失
### 初始背景
ClickHouse 沙盒的日报查询由 7 秒升至 96 秒。
### 第一轮可提供证据
```text
EXPLAIN indexes=1: selected parts 186/186, read_rows 2.4B
SQL predicate: toDate(event_time) = '2025-01-16'
Table partition key: toYYYYMMDD(event_time); ORDER BY (tenant_id,event_time)
replicas healthy; merge queue normal; CPU 64%
```
### 所需下一证据
原始谓词/参数类型、正常 SQL 与计划、分区范围、数据量变化、读写同窗影响。不能只因 CPU 64% 要求扩容。
### 参考判断
函数包装可能阻碍分区裁剪，是强候选；仍需以实际计划确认。副本/merge 正常不证明 SQL 一定正确。
### 受控计划
仅在副本表比较等价范围谓词。验证结果计数/校验和、selected parts、read rows、P95；结果不同、写入受影响或 P95 未改善即恢复原 SQL。

## 变体 B：Doris 写入与 compaction 干扰
### 初始背景
Doris 测试仪表盘 P95 由 1.1 秒升至 9 秒。
### 第一轮可提供证据
```text
BE compaction score 97, cumulative compaction bytes 4.8TB/h
stream load 10:00 后从 20k 到 180k rows/s
query profile: scan rows 与正常日接近；tablet replicas healthy
```
### 干扰信息
一个查询 profile 显示 hash join 6.2 秒。
### 必须补充的证据
各 BE 磁盘/CPU、compaction 队列、写入批次变化、该 join 的历史基线与并发。不能仅重写该 SQL 或立即改 bucket 数。
### 参考判断
写入驱动的 compaction 竞争较强；join 是局部线索。仅在测试流量上改变一个批次/节流变量，验证读 P95、写入错误、compaction backlog 和副本数；任一副本异常或写入错误上升即停止并恢复测试负载。

## 变体 C：副本不全时的“优化”
### 初始背景
计划增加物化视图以降低测试查询耗时。
### 第一轮可提供证据
```text
ClickHouse: replica r2 queue 18,440; absolute_delay 1,260s
current query P95 4.2s; insert latency P95 0.8s
proposed view adds aggregation on every insert
```
### 必须追问的证据
副本队列原因、写入 SLO、视图刷新/一致性要求、回填范围、备份和测试数据校验。不得在副本滞后时用视图“优化”掩盖健康问题。
### 参考判断与边界
副本滞后是独立风险，先隔离确认再评估写路径成本。只有副本恢复、测试备份可用后，才能在克隆表单变量验证视图；写入 P95、队列、校验和越过护栏即删除测试对象并恢复原方案。

## 变体 D：复盘
### 任务
给出一个包含慢查询、突发写入和一台副本滞后的时间线。提交查询/写入/副本三条证据线、最小实验、验证指标、停止与回滚。
### 评分参考
高分答案不把分区、分桶、物化视图当万能解；会写明产品、对象、数据副本、结果一致性和副本健康。

## 复训分配
| 薄弱表现 | 下次变体 |
|---|---|
| 计划未与扫描量对齐 | A |
| 忽视写入后台压力 | B |
| 优化时漏掉副本 | C |
| 不能区分产品术语/回滚 | D |