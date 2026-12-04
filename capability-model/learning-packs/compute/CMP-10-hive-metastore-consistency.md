# CMP-10：Hive Metastore 元数据不一致的可逆修正

**适用能力**：比较声明 schema、表定义、分区元数据、查询表现和变更历史，提出可逆测试修正。  
**后续考核**：[CMP-10](../../scenario-packs/compute-authority-pack.md#cmp-10hive-metastore-元数据不一致)  
**独立练习证据包**：[CMP-10 A/B/C/D 变体](../../practice-packs/compute/CMP-10-hive-metastore-consistency-variants.md)  
**前提**：测试目录、测试表副本、只读优先。

---

## 1. 系统模型、术语与目标

Hive Metastore 保存 database、table、schema、partition、location 与 table properties；底层文件/目录由存储系统保存。声明 schema（契约或建表来源）、Metastore table definition、partition metadata、实际文件 schema 和查询结果可能在演进、失败写入或手工路径操作后不一致。一个错误的 partition location 可使查询漏读；一个 schema 演进不匹配可导致读失败或隐式转换。

目标是先用只读比较定位差异，再在可删除的测试目录中验证最小、可逆修正，绝不执行破坏性操作。

## 2. 证据逐项解释与诊断

| 证据 | 回答的问题 | 不能单独证明 |
|---|---|---|
| 声明 schema / 数据契约 | 业务预期字段与类型 | Metastore 当前定义正确 |
| `DESCRIBE FORMATTED` / table DDL | 表、Serde、location、properties | 每个分区已注册 |
| partition metadata | 分区键、location、注册状态 | 目录文件内容正确 |
| 测试查询结果/错误 | 用户可见影响 | 差异来自哪一层 |
| 变更历史、写入 run ID | 哪次变更可能引入偏差 | 作者就是根因 |

诊断从只读清单开始：固定 table/partition 范围与时间窗，导出 DDL 和分区列表，列出测试目录，比较文件 schema/行数和查询结果，再关联变更记录。不要把错误归因于作者；证据只支持系统状态和变更时间关系。

## 3. 安全、受控更正与回滚

禁止 `DROP`，禁止无备份的元数据修改，也禁止直接操作生产表。先备份测试表定义、目标分区元数据、目录列表和查询结果。修正只能在可删除的测试表/目录中进行，例如从已验证的正确样本复制 DDL，或为测试分区写入正确 location；一次只改一个差异。

成功标准：修正后读写测试均通过，结果与声明 schema/期望样本一致，元数据与目录对应；回退后能回到原测试状态。停止条件：范围扩展到生产、备份缺失、schema/数据校验失败或无法恢复。回滚恢复备份的测试 DDL/分区元数据并删除新建测试目录。

## 4. 完整合成案例

数据契约声明 `events` 包含 `event_id string, amount decimal(12,2), event_date date`。测试表 DDL 的 schema 相同，但 `SHOW PARTITIONS` 缺少 `event_date=2025-01-03`；底层测试目录存在 1,000 行文件。查询三天汇总仅 2,000 行，变更历史显示一次分区注册任务在该日失败。

先只读导出 DDL、三天 partition metadata、目录清单、每目录行数与查询结果。创建 `events_repair_lab` 及其专用目录副本，仅为缺失日期注册/指向验证过的测试 location。读查询得到 3,000 行，写入一个新的测试分区并读回一致。保存修改前元数据备份；回滚演练删除 `events_repair_lab` 的测试分区定义及专用目录，原表未改动。

结论：证据支持“测试表副本缺少分区元数据”，不支持对生产执行 `MSCK`、`DROP` 或归责个人。若实际文件 schema 与契约不符，应另开 schema 演进验证，不混入本次修正。

## 5. 常见错误

1. 看到查询少行就直接运行破坏性 DDL。
2. 只看目录存在，不核对 Metastore partition。
3. 未备份就修改元数据。
4. 把变更记录当作对作者的归因，而不是待验证线索。

## 6. 渐进练习与变体

- **A**：解释声明 schema、table definition、partition metadata 与实际目录各表示什么。
- **B**：分区已注册但 location 指向空测试目录。说明与“缺少分区”的差异和只读证据。
- **C**：schema 不匹配、一个分区缺失且仅允许测试副本操作。写出候选分离、最小修正、停止与回滚。
- **D**：评审“先 DROP 再重建”提案，改写成备份、只读比较、可逆测试和读写验证计划。

## 7. 官方资料与版本锁定

- [Apache Hive documentation](https://hive.apache.org/docs/)
- [Hive language manual: DDL](https://cwiki.apache.org/confluence/display/Hive/LanguageManual+DDL)
- [Hive metastore administration](https://cwiki.apache.org/confluence/display/Hive/AdminManual+MetastoreAdministration)

锁定 Hive/Metastore 版本、存储格式、DDL 语义、文档检索日期和测试目录标识。升级 Hive 或变更 schema 演进策略后，重新验证只读检查、修正和回滚流程。