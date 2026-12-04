# COM-01 Trino 慢查询与资源压力：可执行变体练习包

> 引导者一次只展示初始背景及学习者当轮请求的证据。以下 query ID、SQL、指标与日志均为虚构的非生产沙盒数据；不得据此取消查询、变更生产资源或 Connector 配置。

## 变体 A：倾斜的 join
### 初始背景
沙盒报表 `q_2025_01_17_001` 从 42 秒升至 8 分 36 秒，影响单一测试仪表盘。
### 第一轮可提供证据
```text
Query: queued 0.3s, planning 1.1s, execution 514s
Stage 3 tasks: median input 1.8GB / 62s; task 3.7 input 31.9GB / 487s
Workers: CPU 48–61%, peak memory 67%; hive read P95 84ms（基线 80ms）
EXPLAIN: orders JOIN customers ON customer_id, then GROUP BY region
```
### 学习者应提出的下一步
索取同窗 join key 分布、慢 task 所在 worker 与重试/blocked 指标、SQL/统计变更记录和同 catalog 对照查询；不能凭总时长要求加 Worker。
### 参考判断
阶段内单 task 输入和时长显著偏离、Connector 稳定，支持 join key 或 split 倾斜候选；CPU 不是全局饱和证据。还未证明是统计过期还是数据本身倾斜。
### 安全受控计划
仅在副本数据比较“join 前过滤/预聚合”的一项 SQL 改写。以结果行数与金额校验、扫描字节、P95、最大 task 输入为验证；结果不一致、峰值内存超过 80% 或 P95 上升即停止，恢复原 SQL。

## 变体 B：排队不是 SQL 回归
### 初始背景
10:00 后 20 条测试查询均变慢，值班称“优化器坏了”。
### 第一轮可提供证据
```text
15m: queued P95 188s（基线 3s），execution P95 31s（基线 29s）
resource group=adhoc: running 12/12, queued 37
Coordinator log: admitted query after 176421ms queue wait
Worker CPU 55%, memory pool 58%; EXPLAIN 与昨日相同
```
### 干扰信息
其中一条查询扫描 1.4TB，且一个 Worker CPU 为 89%。
### 必须补充的证据
资源组配额/并发变更、提交速率、该大查询的身份与批准范围、其他资源组是否同样排队、Coordinator 事件时间线。
### 参考判断
证据最强地支持准入/并发竞争；一个大扫描查询与单 Worker 高 CPU 是待隔离线索，不足以解释所有查询排队。禁止先改所有 SQL 或全局扩容。
### 合格方案
在隔离资源组用一个固定测试查询，单变量降低测试提交并发，比较 queue time、execution 和相邻组影响。超过测试配额、影响非测试组或没有原组配置快照即停止；回滚为原测试负载和资源组参数。

## 变体 C：内存与 Connector 干扰
### 初始背景
一条测试查询报 `EXCEEDED_GLOBAL_MEMORY_LIMIT`，同时对象存储出现两次 503。
### 第一轮可提供证据
```text
Query memory: 91%→99%, spill 0B, blocked 6%; aggregation stage input 420GB
Object-store read P95: 92ms→110ms; 503 at 10:12:04, 10:12:05
Other five same-bucket queries complete in 34–49s
```
### 必须追问的证据
完整计划和聚合基数、并发查询/内存池时间线、503 重试与实际读取失败、数据版本、测试 session 配置。不得把两条 503 或“内存满”单独定为根因。
### 参考判断与边界
当前主候选是聚合工作集或共享内存竞争；对象存储瞬时异常需要核对但证据较弱。只能在一次 15 分钟沙盒窗口测试限制数据范围或预聚合之一，保留原 session。若内存告警、读取错误率上升或结果校验失败，停止并恢复。

## 变体 D：复盘交付
### 背景
09:50 统计任务刷新；10:00 查询变慢；10:05 测试组并发由 4 提至 12；10:12 出现对象存储告警；10:18 有人提议提高全局内存。
### 任务与评分参考
提交 150 字内汇报及诊断记录：范围/基线、事实时间线、假设与未知项、三个只读证据请求、禁止动作、单变量实验、结果校验、停止与回滚。高分答案将排队、倾斜、对象存储分线验证，不把提高全局内存作为默认修复。

## 复训分配
| 薄弱表现 | 下次变体 |
|---|---|
| 把总耗时直接归因 CPU | A |
| 忽略 queued 与资源组 | B |
| 不能说明证据不足 | C |
| 缺失结果校验或回滚 | D |