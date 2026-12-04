# COM-05 MySQL/PostgreSQL 复制、执行计划与锁资源诊断：可执行变体练习包

> 全部状态、LSN/binlog 位置、SQL 与日志是虚构测试库证据。按需逐轮展示。不得故障切换、跳过复制错误、清理数据或混用 MySQL/PostgreSQL 命令语义。

## 变体 A：PostgreSQL 回放滞后
### 初始背景
测试 PostgreSQL standby 报告 replay lag 14 分钟，读取报表落后。
### 第一轮可提供证据
```text
pg_stat_replication: sent_lsn=0/7B120000, write_lsn=0/7B120000, replay_lsn=0/751A0000
replay lag grows 2m→14m; network retransmits baseline
standby: long query duration 1,067s, xid age rising; disk/CPU normal
```
### 所需下一证据
主库写入速率与时钟、standby 锁等待/恢复冲突、长查询归属、WAL 接收/回放趋势及备份恢复状态。LSN 差不能单独说明网络根因。
### 参考判断
接收接近 sent 而 replay 落后，结合 standby 长查询，支持回放受查询/冲突阻塞候选；尚需锁与恢复日志确认。
### 受控计划
只在克隆 standby 终止经批准的测试长查询或调低其测试时长，验证 replay LSN 追赶、查询结果与错误率。任何复制中断、读校验异常或范围越界即停止，恢复测试会话。

## 变体 B：MySQL 慢查询并非索引缺失
### 初始背景
MySQL 沙盒订单查询由 80ms 升至 4.5s。
### 第一轮可提供证据
```text
EXPLAIN ANALYZE: index range scan estimated 400 rows, actual 510 rows
performance_schema: lock wait 4.1s on orders, blocking trx age 310s
CPU 31%, buffer pool reads baseline; replica SQL lag stable
```
### 干扰信息
优化器建议存在一个覆盖索引候选。
### 参考判断
计划访问路径与实际行数合理，锁等待解释主要耗时；立即建索引不能解决阻塞且会增加写入风险。
### 必须补充与合格方案
要求 blocking transaction 的业务归属、锁类型、事务时间线和写入基线。在测试库单变量缩短/拆分合成事务，验证锁等待、P95、提交正确性和复制状态；错误率或复制 lag 护栏触发即恢复原测试脚本。

## 变体 C：复制错误与备份不充分
### 初始背景
MySQL replica SQL thread stopped，值班建议跳过一条错误。
### 第一轮可提供证据
```text
Last_SQL_Error: Duplicate entry 'A-42' for key 'orders.uk_order'
Retrieved_Gtid_Set advances; Executed_Gtid_Set stalls
last backup verified 11 days ago; restore rehearsal unavailable
```
### 必须追问的证据
错误事务与业务一致性影响、binlog/GTID 范围、上游/下游数据差异、备份可恢复性、批准恢复路径。禁止跳错误或直接重建副本。
### 参考判断与边界
复制中断和数据一致性风险已成立，根因与安全修复尚未成立。先在隔离副本演练经批准路径并校验关键表；校验失败、备份不可恢复或影响范围未知即停止并升级。

## 变体 D：跨产品复盘
### 任务与评分参考
提交一页诊断：明确产品、复制测量口径、计划/锁/资源证据、未知项、只读优先级、克隆库单变量验证、成功/停止/恢复。高分答案不会将 MySQL 位置与 PostgreSQL LSN 混用。

## 复训分配
| 薄弱表现 | 下次变体 |
|---|---|
| 复制 lag 未区分传输/回放 | A |
| 见慢查询就加索引 | B |
| 建议跳复制错误 | C |
| 产品边界或回滚缺失 | D |