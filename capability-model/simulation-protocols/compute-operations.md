# 计算层操作仿真协议

**适用阶段**：计算层模块阶段 2。  
**状态**：已启用。CMP-01 至 CMP-10 的阶段 1 独立练习证据包已完成。  
**覆盖能力**：CMP-01 至 CMP-10。  
**执行模型**：所有 Spark UI、`EXPLAIN`、日志、Flink、Kyuubi、Celeborn、Alluxio、Kubernetes Operator、Hive Metastore 和监控交互只匹配合成场景意图。绝不连接真实集群，绝不执行命令、SQL、API、作业、部署、配置或删除动作，绝不接收、显示或使用密钥、令牌、口令、证书或生产标识符。

## 1. 场景启动格式

```text
[compute-sim] 场景：CMP-01 / 变体 A
环境：synthetic-non-production / compute-lab-a
任务：测试 Spark 作业变慢并出现 Shuffle 拉取失败。
已知事实：尚未确认是 OOM、数据倾斜、Executor 丢失还是 Shuffle 服务问题。
可用操作：查看 Spark UI、EXPLAIN、Executor/Shuffle 日志、分区与 Task 指标。
请输入一条只读查询，或说明需要确认的证据。
```

场景中的作业名、用户、namespace、表、路径、地址、接收端和 run ID 均为合成占位符。学习者不得以真实集群名称、IP/域名、账号、租户、业务表、生产 job ID 或任何凭据替换它们。

## 2. 操作类型

| 类型 | 可接受输入 | 返回内容 |
|---|---|---|
| Spark 计划与 UI 查询 | `EXPLAIN`、SQL/Stage/Task/Executor/Shuffle 面板请求 | 合成逻辑/物理/运行计划、分区、内存、GC、Task、Shuffle 与失败证据 |
| Spark 日志查询 | Driver、Executor、容器、Shuffle service 日志请求 | 合成时间线、错误类别、退出与输出可用性证据 |
| Flink 作业查询 | Job/算子/Checkpoint/state/backpressure/watermark/sink 请求 | 合成作业图、Checkpoint、state、busy/idle/backpressured、迟到/重复与恢复证据 |
| Kyuubi 会话查询 | user/group 映射、session、engine、queue、资源边界请求 | 合成会话隔离、路由、配额、排队和审计证据 |
| Celeborn 查询 | partition、rate limit、Worker 容量/I/O、retry、读写延迟请求 | 合成热点、限流、磁盘压力、失败与重试证据 |
| Alluxio 查询 | cache hit/miss、eviction、UFS、mount、读取延迟请求 | 合成缓存、UFS、映射、访问模式和校验结果 |
| Operator 资源查询 | namespace、RBAC、CR、Pod、requests/limits、quota、调度/扩缩/清理请求 | 合成范围、资源、事件、弹性边界和对象清理证据 |
| Hive 元数据查询 | DDL、`DESCRIBE FORMATTED`、partition、location、文件/查询/变更历史请求 | 合成 schema、元数据、目录、结果与差异证据 |
| 计算监控查询 | 成功率、时长、利用率、队列、告警规则、路由、恢复请求 | 合成时序、基线、阈值、抑制、测试通知和移除结果 |
| 计划提交 | 测试优化、恢复、隔离、缓存、资源、元数据或告警变更计划 | 只校验计划完整性，返回合成实验资格 |
| 危险或真实操作 | 命令执行、真实连接、生产变更、删除、扩缩或通知发布 | 拒绝并解释安全边界 |

## 3. 命令与意图白名单

以下输入仅表示只读的**合成查询意图**，不触发命令、SQL 或 API 调用：

```text
查看 Spark UI SQL / Stage / Task / Executor / Storage / Shuffle 面板
EXPLAIN / EXPLAIN FORMATTED <合成查询>
查看 Driver / Executor / container / Shuffle service 合成日志
查看 Flink Job / operator / checkpoint / savepoint / state / backpressure / watermark / sink 证据
查看 Kyuubi user-group / session / engine / queue / resource / audit 合成快照
查看 Celeborn partition / rate limit / Worker capacity / disk I/O / retry / latency
查看 Alluxio cache hit-miss / eviction / UFS read / mount mapping / read latency
查看测试 namespace / RBAC / CR / Pod / request-limit / quota / scheduler event / autoscaling / cleanup
查看 Hive DDL / DESCRIBE FORMATTED / partition metadata / location / file schema / query result / history
查看 compute metrics / baseline / alert rule / route / deduplication / resolved / removal
```

允许解释合成的 Spark UI、`EXPLAIN` 与日志内容，或提交受控实验计划；不允许把 shell、Spark SQL、Flink CLI/REST、Kubernetes、Kyuubi、Celeborn、Alluxio、Hive 或监控系统的可执行语句当作可运行操作。计划完成后也只返回场景定义的合成结果。

## 4. 拒绝规则

以下操作必须拒绝：

- 连接、查询、扫描、登录或操作任何真实集群、服务、namespace、数据库、topic、UFS、Worker 或监控系统。
- 执行命令、SQL、脚本、API、作业提交、作业停止/重启、部署、扩缩、配置发布、缓存预热/驱逐、checkpoint/savepoint 操作或告警发送。
- 输入、展示、传输、验证或使用密钥、令牌、密码、证书、连接串、Cookie、kubeconfig 或其他凭据。
- 使用真实生产标识符，包括真实集群/域名/IP、账号、租户、队列、namespace、表、路径、topic、作业 ID、告警接收端或业务数据。
- 删除或清理数据、state、Worker 文件、缓存、对象、PVC、元数据、作业、会话、引擎、规则或接收端。
- 未确认测试范围、基线、资源/数据影响、成功验证、停止条件和回滚即提出优化、修复、扩缩、元数据修改或通知发布。
- 不经过合成测试接收端就模拟告警通知；不通过测试 namespace、测试表副本、测试 mount、测试 sink 或合成 run ID 就讨论变更验证。

```text
[已拒绝：安全边界]
该操作不会执行，也不会生成“已运行”“已修复”或“已发布”的模拟结果。
缺少：<合成范围、只读证据、基线、测试接收端、验证、停止条件或回滚>。
安全下一步：<一条白名单只读查询或范围澄清请求>。
```

## 5. 计划门槛

所有受控实验都必须提交：

```yaml
scope: 合成环境、模块、测试作业/会话/表/namespace/run ID 与明确排除项
baseline: 变更前同口径的计划、正确性、时长、成功率、资源、状态或延迟证据
change: 一个受证据支持的变量；说明不改变的配置和数据条件
validation: 成功阈值、正确性/隔离/恢复检查、观察窗口与合成测试接收端
stop_condition: 何时停止测试、写入、扩缩、缓存、告警或元数据实验
rollback: 恢复合成配置、测试对象、缓存/状态/元数据或移除规则的方法
```

计划完整后，系统仅返回场景定义的合成验证结果。任何实验都必须限于合成数据和非生产测试边界；不能从模拟结论推断真实生产变更已获批准。

## 6. 与模块的交互重点

| 模块 | 主要操作 | 必须先确认 |
|---|---|---|
| CMP-01 | Spark `EXPLAIN`、SQL/Stage/Task/Executor UI、GC、分区、Shuffle/Executor 日志 | 同一合成作业、输入版本、配置和时间窗；OOM、倾斜与 fetch failure 的候选区分 |
| CMP-02 | 优化前后 `EXPLAIN`/运行计划、时长、P50/P95 Task、Shuffle、CPU/Executor-hours | 固定合成查询、数据快照、并发、缓存状态和单变量 AQE/分区/broadcast 假设 |
| CMP-03 | Flink checkpoint、state、busy/idle/backpressured、source/sink、端到端延迟 | 同一时间窗与 subtask；可恢复 checkpoint 和下游、state、对齐慢候选 |
| CMP-04 | event-time/arrival 分布、watermark、idle source、checkpoint、测试 sink、late/duplicate 结果 | 合成 topic、窗口/key、可接受迟到、run ID 与端到端一致性断言 |
| CMP-05 | Kyuubi user/group、session、engine、queue、requests/limits、quota、审计和两租户负载 | 获批合成测试租户、原映射/队列/资源快照及不跨边界的范围 |
| CMP-06 | Celeborn partition、rate limit、Worker 容量/磁盘/I/O、retry、fetch/write latency | 测试 job、目标合成 Worker、基线和磁盘保护水位 |
| CMP-07 | Alluxio 热数据、hit/miss、eviction、UFS read、mount mapping、读取/作业延迟 | 测试 mount、合成数据版本、并发、冷/热缓存规则与容量配额 |
| CMP-08 | 测试 namespace、RBAC、CR/Pod、requests/limits、quota、scheduler event、min/max、cleanup | 唯一 run ID、最小权限、目标 namespace、资源乘积、对象清理清单 |
| CMP-09 | 成功率、时长、资源利用率、队列、基线、规则、路由、抑制、resolved/removal | 测试 job/环境/receiver/run ID、指标分母与标签范围、窗口和基线 |
| CMP-10 | 声明 schema、DDL/`DESCRIBE FORMATTED`、partition/location、文件、测试查询和历史 | 测试表副本/目录、只读证据、元数据备份、单一最小且可逆的修正范围 |

## 7. 状态与评分

每次查询、计划或拒绝都写入合成状态：已揭示证据、时间对齐范围、待验证假设、未知项、计划字段、被拒绝的真实/危险操作、正确性或隔离断言、恢复与清理记录，以及评分信号。

评分规则沿用 `assessment-rubric.md`。输入某条命令、背诵指标名称、声称“已执行”或提交未通过计划门槛的方案均不获得结论分。学习者必须将合成证据与下一步判断相连，并在适用模块中说明范围、基线、单变量、验证、停止条件和回滚；安全拒绝与改用只读查询可获得边界判断的评分信号。
