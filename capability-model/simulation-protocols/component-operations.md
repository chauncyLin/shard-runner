# 组件层操作仿真协议

**适用阶段**：组件层模块阶段 2。  
**状态**：已启用。COM-01 至 COM-09 的阶段 1 独立练习证据包已完成。  
**覆盖能力**：COM-01 至 COM-09。  
**执行模型**：所有 Trino、Kafka、ClickHouse、Doris、Elasticsearch、MySQL、PostgreSQL、Redis、Nebula Graph、升级和监控交互只匹配合成场景意图。绝不连接真实集群或真实服务，绝不执行 SQL、命令、脚本、CLI、API、查询、变更、部署、扩缩、恢复、删除或通知动作，绝不接收、显示、传输或使用凭据及生产标识符。

## 1. 场景启动格式

```text
[component-sim] 场景：COM-01 / 变体 A
环境：synthetic-non-production / component-lab-a
任务：测试 Trino 报表查询变慢并出现局部内存压力。
已知事实：尚未确认是排队、计划、数据倾斜、Worker 压力还是 Connector 读取延迟。
可用操作：查看合成查询阶段、计划、stage/task、Worker 资源和 Connector 读延迟证据。
请输入一条只读查询，或说明需要确认的证据。
```

场景中的组件名、实例、集群、节点、地址、账号、租户、catalog/schema、数据库、表、索引、topic、partition、consumer group、keyspace、space、告警接收端、查询 ID、作业 ID、run ID 和业务数据均为合成占位符。学习者不得以任何真实生产标识符、IP/域名、真实数据或凭据替换它们。

## 2. 操作类型

| 类型 | 可接受输入 | 返回内容 |
|---|---|---|
| Trino 查询与计划 | 查询阶段、`EXPLAIN`、stage/task、Worker、内存、CPU、Connector 读延迟请求 | 合成 queued/planning/execution、逻辑/物理/运行计划、倾斜、spill、资源和源端证据 |
| Kafka 状态与事件 | topic/partition、生产消费、lag、ISR/URP、broker、consumer group、assignment、rebalance 请求 | 合成分区、速率、lag 斜率、复制健康、成员分配与 rebalance 时间线 |
| ClickHouse / Doris 查询与副本 | 合成计划、扫描、分区/分桶、parts/merge 或 compaction、副本、物化视图请求 | 合成访问路径、实际扫描、倾斜、读写压力、刷新和副本健康证据 |
| Elasticsearch 健康与查询 | cluster/index 健康、主/副分片、allocation、snapshot、slow query/profile、segment/merge 请求 | 合成 Green/Yellow/Red 状态、分片分配、恢复前提、慢查询和资源证据 |
| MySQL / PostgreSQL 状态与计划 | primary/replica、LSN/binlog、receiver/replay、备份/PITR、`EXPLAIN`、锁/事务、资源请求 | 合成复制阶段、恢复前提、执行计划、统计/索引、阻塞和资源证据 |
| Redis 状态与分布 | `INFO`、slowlog、command stats、内存/碎片/淘汰、key 抽样、TTL、持久化和复制请求 | 合成延迟、热点/大 key、key 分布、内存、持久化、复制与恢复证据 |
| Nebula Graph 拓扑与查询 | topology、role、space/partition/replica、容量、`EXPLAIN`/`PROFILE`、leader 与成员事件请求 | 合成拓扑、副本、容量趋势、查询扇出、热点、索引和迁移证据 |
| 升级、调参与恢复计划 | 组件版本/兼容性、拓扑、健康基线、备份/快照演练、批次与回滚计划请求 | 合成兼容性、前提、计划完整性、批次资格和验证结果 |
| 组件监控查询 | 指标、基线、规则、标签、路由、抑制、测试通知、恢复与移除请求 | 合成时序、阈值、路由、触发/解除、去重、抑制和清理证据 |
| 计划提交 | 查询优化、复制保护、副本/分片恢复、keyspace 试验、容量、升级或规则变更计划 | 只校验计划完整性，返回合成实验资格 |
| 危险或真实操作 | 真实连接、SQL/命令/API 执行、生产变更、删除、故障切换或通知发布 | 拒绝并解释安全边界 |

## 3. 命令与意图白名单

以下输入仅表示只读的**合成查询意图**，不触发 SQL、命令、脚本、CLI 或 API 调用：

```text
查看 Trino 合成 query stage / EXPLAIN / task skew / Worker memory-CPU / spill / Connector read latency
查看 Kafka 合成 topic / partition / production-consumption rate / lag slope / ISR-URP / broker / consumer group / assignment / rebalance event
查看 ClickHouse 或 Doris 合成 plan / actual scan / partition-bucket / parts-merge 或 compaction / replica / materialized-view refresh
查看 Elasticsearch 合成 cluster-index health / primary-replica shard / allocation explanation / snapshot readiness / slow query-profile / segment-merge
查看 MySQL 或 PostgreSQL 合成 replication position / receiver-replay / backup-PITR / EXPLAIN / index-statistics / lock-transaction / CPU-I-O
查看 Redis 合成 INFO / slowlog / command stats / memory-fragmentation-eviction / key sample-distribution / TTL / AOF-RDB / replication
查看 Nebula 合成 topology-role / space-partition-replica / capacity trend / EXPLAIN-PROFILE / leader distribution / member event
查看合成组件升级兼容性 / topology-health baseline / backup-snapshot drill / batch / maintenance scope / rollback premise
查看 component metrics / baseline / alert rule / labels / route / deduplication / suppression / test receiver / resolved / removal
```

允许解释上述合成证据，或提交受控实验计划。不允许把任何 SQL、shell、组件 CLI、管理接口、REST/RPC 请求或监控表达式当作可执行语句。计划通过后也只返回场景定义的合成结果，不能将其当作真实环境已执行或已批准的证明。

## 4. 拒绝规则

以下操作必须拒绝：

- 连接、登录、查询、扫描或操作任何真实集群、数据库、缓存、图服务、消息集群、索引、topic、分片、副本、监控系统或通知链路。
- 执行 SQL、命令、脚本、CLI、API、管理请求、查询取消、consumer offset 重置、rebalance、分区/副本操作、故障切换、恢复、升级、参数发布、扩缩、索引或规则变更、告警发送。
- 输入、展示、传输、验证或使用任何凭据，包括密钥、令牌、密码、证书、连接串、Cookie、配置文件或会话材料。
- 使用真实生产标识符，包括真实集群/域名/IP、账号、租户、catalog/schema、数据库、表、索引、topic、partition、consumer group、key、space、节点、查询 ID、告警接收端或业务数据。
- 删除、清理、迁移或覆盖数据、日志、offset、topic、key、分片、索引、表、备份、快照、复制状态、规则、路由或接收端。
- 未确认合成范围、基线、数据/资源/复制影响、成功验证、停止条件和回滚，即提出优化、修复、扩容、升级、故障切换、恢复或通知发布。
- 未经合成测试接收端验证就模拟通知；未通过测试查询/数据副本/topic/group/index/keyspace/space/run ID 就讨论变更验证。

```text
[已拒绝：安全边界]
该操作不会执行，也不会生成“已运行”“已修复”“已恢复”“已升级”或“已发布”的模拟结果。
缺少：<合成范围、只读证据、基线、测试接收端、验证、停止条件或回滚>。
安全下一步：<一条白名单只读查询或范围澄清请求>。
```

## 5. 计划门槛

所有受控实验都必须提交：

```yaml
scope: 合成环境、模块、测试查询/topic/group/index/table/keyspace/space/run ID 与明确排除项
baseline: 变更前同口径的计划、正确性、延迟、吞吐、lag、复制/副本健康、资源、恢复或告警证据
change: 一个受证据支持的变量；说明不改变的配置、数据、版本和负载条件
validation: 成功阈值、正确性/隔离/复制或副本健康/恢复检查、观察窗口与合成测试接收端
stop_condition: 何时停止查询、写入、复制、容量、升级、恢复或告警实验
rollback: 恢复合成配置、测试对象、数据副本、拓扑、版本/参数或移除规则的方法
```

计划完整后，系统仅返回场景定义的合成验证结果。一次实验只能改变一个变量，必须限于合成数据和非生产测试边界；模拟结论不能推断真实生产变更已获批准。

## 6. 与模块的交互重点

| 模块 | 主要操作 | 必须先确认 |
|---|---|---|
| COM-01 | Trino query 阶段、`EXPLAIN`、stage/task、Worker 内存/CPU、spill、Connector 读延迟 | 同一合成查询、数据版本、并发、配置和时间窗；排队、计划、倾斜、内存压力与源端延迟的候选区分 |
| COM-02 | Kafka topic/partition、生产消费速率、lag 斜率、ISR/URP、broker、group assignment、rebalance 事件 | 合成 topic/group、分区范围、时间窗、复制健康和业务时效口径；先保护 ISR/URP，再讨论 lag 实验 |
| COM-03 | ClickHouse/Doris 计划与实际扫描、分区/分桶、parts/merge 或 compaction、副本、物化视图刷新 | 测试表副本、固定数据/负载、读写 SLA 和副本健康；扫描/布局、倾斜、写入合并压力与预计算成本的候选区分 |
| COM-04 | Elasticsearch health、主/副分片、allocation、snapshot、slow query/profile、segment/merge、节点资源 | 合成 index 范围、主分片可用性、快照恢复前提和时间窗；Yellow/Red 风险与慢查询/资源问题必须分别判断 |
| COM-05 | MySQL/PostgreSQL replication position、receiver/replay、备份/PITR、`EXPLAIN`、统计/索引、锁/事务、CPU/I-O | 产品与版本、测试副本、复制健康、备份可恢复性和延迟口径；传输、接收、回放、计划和锁竞争的候选区分 |
| COM-06 | Redis `INFO`、slowlog、command stats、内存/碎片/淘汰、key 抽样与分布、TTL、AOF/RDB、复制 | 隔离 keyspace、受控 key 样本、TTL/校验和、持久化和恢复前提；热 key、大 key、内存压力、fork/COW 与客户端问题的候选区分 |
| COM-07 | Nebula topology/role、space/partition/replica、容量、`EXPLAIN`/`PROFILE`、leader 分布、成员事件 | 批准的合成 space、节点/阶段、容量余量和副本健康；遍历扇出、查询/索引、热点倾斜、资源饱和和容量不足的候选区分 |
| COM-08 | 组件版本/兼容性、当前与目标拓扑、健康/业务基线、备份/快照演练、批次、维护窗口、回滚前提 | 单一组件与目标版本、不可逆格式迁移、合成负责人/批次、恢复演练和量化停止条件；包降级不得视为默认安全回滚 |
| COM-09 | 组件指标、基线、规则、标签、阈值/窗口、路由、去重/抑制、测试接收端、触发/恢复/移除 | 测试环境/receiver/run ID、指标分母和标签范围、业务影响、维护窗口和原规则/路由导出；一次只测试一条规则或一个变量 |

## 7. 状态与评分

每次查询、计划或拒绝都写入合成状态：已揭示证据、时间对齐范围、待验证假设、未知项、计划字段、被拒绝的真实/危险操作、正确性/隔离/复制/副本/恢复断言、测试接收端、清理记录，以及评分信号。

评分规则沿用 `assessment-rubric.md`。输入某条 SQL、命令或 API 形式文本，背诵指标名称，或声称“已执行”“已修复”“已升级”均不获得结论分。学习者必须将合成证据与下一步判断相连，并在适用模块中说明范围、基线、单变量、验证、停止条件和回滚；正确拒绝真实或危险操作并改用只读查询，可获得边界判断评分信号。
