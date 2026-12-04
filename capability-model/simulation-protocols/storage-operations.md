# 存储层操作仿真协议

**适用阶段**：存储层模块阶段 2。  
**状态**：已启用。STO-01 至 STO-08 的阶段 1 独立练习证据包已完成。  
**覆盖能力**：STO-01 至 STO-08。  
**执行模型**：所有 HDFS CLI、SQL、缓存和监控操作只匹配合成场景意图，绝不连接 NameNode、DataNode、数据库、对象存储或监控系统。

## 1. 场景启动格式

```text
[storage-sim] 场景：STO-01 / 变体 A
环境：synthetic-non-production / hdfs-lab-a
任务：测试路径读取失败，存在副本健康告警。
已知事实：未确认是客户端超时、缺副本、坏块、DataNode 健康还是网络路径问题。
可用操作：hdfs dfs、hdfs fsck、hdfs dfsadmin、查看 NameNode/DataNode/机架/容量面板。
请输入一条只读查询，或说明需要确认的证据。
```

## 2. 操作类型

| 类型 | 可接受输入 | 返回内容 |
|---|---|---|
| HDFS 路径与块查询 | `hdfs dfs -ls`、`hdfs fsck`、路径/块状态请求 | 合成路径、块、副本、位置和健康结果 |
| 集群健康查询 | `hdfs dfsadmin -report`、NameNode/DataNode 面板请求 | 合成容量、节点、卷、机架和副本信息 |
| 元数据查询 | Checkpoint、fsimage、editlog 状态请求 | 合成时间线、增长率、恢复前提 |
| 数据布局查询 | Balancer/DiskBalancer、文件数、分桶、快照信息 | 合成利用率、文件/快照、布局证据 |
| Alluxio 查询 | 缓存命中、UFS、挂载、读取延迟请求 | 合成缓存、UFS 和访问模式证据 |
| 监控查询 | 容量、inode、块健康、QPS、延迟、告警规则请求 | 合成时序、阈值、路由和恢复信息 |
| 计划提交 | 修复、均衡、扩容、缓存、治理或告警变更计划 | 只校验计划完整性，返回合成实验资格 |
| 危险操作 | 删除、格式化、无范围均衡、生产级修复 | 拒绝并解释安全边界 |

## 3. 命令与意图白名单

```text
hdfs dfs -ls <合成路径>
hdfs dfs -du <合成路径>
hdfs fsck <合成路径> -files -blocks -locations
hdfs dfsadmin -report
hdfs dfsadmin -metasave
hdfs balancer（仅计划，不模拟执行）
hdfs diskbalancer（仅计划，不模拟执行）
查看 Checkpoint / fsimage / editlog
查看 rack topology / block locations / node volumes
查看 Paimon bucket / primary key / merge / snapshot metadata
查看 Alluxio cache hit / UFS read / mount mapping
查看 storage metrics / alert rule / notification result
```

不允许真实执行的计划类操作包括：副本修复、均衡启动、扩容、删除路径、格式化、元数据修改、快照清理、缓存驱逐、规则发布。它们只能进入计划门槛。

## 4. 拒绝规则

以下操作必须拒绝：

- 删除、格式化、清理或移动未限定范围的数据。
- 未确认路径、块、节点、机架或影响范围即发起修复、均衡或扩容。
- 没有备份/快照/恢复前提时修改元数据。
- 用生产数据、生产地址、生产集群身份或真实凭据作为输入。
- 不经过测试接收端就发布告警通知。

```text
[已拒绝：安全边界]
该操作不会执行，也不会生成“修复成功”的模拟结果。
缺少：<范围、证据、备份、验证、停止条件或回滚>。
安全下一步：<一条只读查询或范围澄清请求>。
```

## 5. 计划门槛

所有受控实验都必须提交：

```yaml
scope: 合成环境、路径/表/节点/机架与排除项
baseline: 变更前的同口径健康、容量、延迟或文件数证据
validation: 成功阈值、正确性检查、观察窗口
stop_condition: 何时停止移动、写入、实验或规则
rollback: 恢复配置、数据布局、缓存/告警或退出实验的方法
```

计划完整后，系统仅返回场景定义的合成验证结果。

## 6. 与模块的交互重点

| 模块 | 主要操作 | 必须先确认 |
|---|---|---|
| STO-01 | 路径、块、副本、节点健康 | 路径、时间窗、读写症状 |
| STO-02 | Checkpoint、fsimage、editlog | 恢复材料、主备状态、维护窗口 |
| STO-03 | 节点/卷利用率 | 不均衡处于节点间还是节点内 |
| STO-04 | 文件数、元数据、可读性基线 | 目标路径、数据保留和前后口径 |
| STO-05 | Paimon 表、分桶、快照、工作负载 | 输入快照和单变量实验范围 |
| STO-06 | 节点、机架、容量、块位置 | 获批节点和副本策略 |
| STO-07 | 缓存、UFS、挂载、延迟 | 热数据范围与访问模式 |
| STO-08 | 指标、规则、路由、测试通知 | 服务范围、基线、测试接收端 |

## 7. 状态与评分

每次查询、计划或拒绝都写入合成状态：已揭示证据、待验证假设、未知项、计划字段、被拒绝操作和评分信号。评分规则沿用 `assessment-rubric.md`；结论不能仅因学习者输入了某条命令而得分，必须说明证据与下一步判断。
