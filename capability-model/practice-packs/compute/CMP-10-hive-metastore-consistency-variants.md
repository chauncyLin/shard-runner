# CMP-10 Hive Metastore 元数据一致性：可执行变体练习包

> 仅使用 `lab_meta` 数据库、可删除测试表和 `lab://cmp10/` 路径。所有 DDL、目录和查询结果为合成数据；先只读比对，禁止 DROP、无备份修改或将作者归为根因。

## 变体 A：分区 location 不一致
### 初始背景
测试表 `lab_meta.orders_daily` 查询 2025-01-03 返回 0 行，声明契约预期 12,480 行。
### 第一轮可提供证据
```sql
DESCRIBE FORMATTED ... PARTITION(dt='2025-01-03')
Location: lab://cmp10/orders/dt=2025-01-02
SHOW PARTITIONS: dt=2025-01-02, dt=2025-01-03
-- storage listing
lab://cmp10/orders/dt=2025-01-03/part-000.parquet  12,480 rows
file schema: order_id string, amount decimal(12,2), dt string
```
### 必须追问与判断
请求 CREATE TABLE、其他分区 location、变更历史、分区备份和只读 count/checksum。分区元数据指到错误目录的证据强；不能从“是谁改的”推根因。
### 安全计划
导出该分区 DDL/元数据快照，**仅在测试表**将 `dt=2025-01-03` location 改到现有测试目录。验证 count、checksum、相邻分区不变及只读/测试写入；失败则用快照恢复旧 location 并记录 run ID。

## 变体 B：声明 schema 与文件 schema 演进
### 初始背景
查询 `lab_meta.customer_v2` 报 `cannot cast string to bigint`。
### 证据
```text
contract: customer_id string, tier string, updated_at timestamp
metastore: customer_id bigint, tier string, updated_at timestamp
parquet files: customer_id string; 17 values include "unknown"
change history: test migration r8 changed metastore only
```
### 干扰与必须追问
分区数正常不说明 schema 正常。必须请求完整 DDL、查询计划、样本值分布、备份与写入方契约。
### 参考判断与受控计划
文件/契约与 Metastore 类型不一致；不能 DROP 重建。克隆为 `customer_v2_cmp10_b`，只将克隆 schema 对齐契约并以 100% 行数、无 cast 错误、样本 checksum 验证。任何写入失败或契约未批准即停止，删除克隆/恢复快照，不操作源表。

## 变体 C：目录与分区元数据不完整
### 初始背景
目录有 `dt=2025-01-04`，但 `SHOW PARTITIONS` 没有该分区；有人建议 `MSCK REPAIR TABLE`。
### 证据
```text
storage: dt=2025-01-04 contains 3 files, schema matches contract
metastore partitions through dt=2025-01-03
history: test writer failed before registration at 02:14
other unexpected directories: _temporary/, dt=bad-date
```
### 必须追问、判断与验证
必须请求目录白名单、文件完成标志、目标分区备份、写入状态。盲目 repair 可能吸收 `_temporary_`/坏目录。仅为已验证日期在测试副本显式 ADD PARTITION；验证分区清单、count、schema 与回退 DROP **该新增测试分区** 的 DDL。任何非白名单目录被识别即停止。

## 变体 D：最小可逆修正评审
### 任务
写出差异矩阵：声明 schema、表定义、分区元数据、目录/文件、查询表现、历史；选择一项测试修正，给出备份、读写验证、停止和回退。
### 评分参考
高分答案以只读证据开始，只改一个差异，保存 DDL/分区快照；建议 DROP、无备份改元数据或归责个人均不通过。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 未比对 location 与目录 | A |
| 忽略 schema/文件契约 | B |
| 盲目执行 repair | C |
| 缺少备份、验证或回退 | D |
