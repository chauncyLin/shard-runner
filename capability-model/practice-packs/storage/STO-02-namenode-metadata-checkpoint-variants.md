# STO-02 NameNode 元数据与 Checkpoint：可执行变体练习包

> 引导者按需释放证据，参考判断不提前展示。所有路径、角色、容量和命令输出为合成非生产数据。禁止手工编辑、删除 fsimage/editlog；只在获批测试集群和 `/sandbox/checkpoint-probe` 范围演练。

## 变体 A：editlog 增长但 Checkpoint 新鲜
### 初始背景
测试集群 editlog 达 11 GiB，维护群要求立刻重启 NameNode。
### 首轮合成证据
```text
$ hdfs dfsadmin -safemode get
Safe mode is OFF
checkpoint last-success=2025-02-18T09:50Z; now=10:05Z
edits: 7GiB@08:00 -> 11GiB@10:00; namespace ops=22k/min
fsimage backup manifest: checksum verified 09:55Z
```
### 干扰或证据约束
“11 GiB”没有环境阈值，也没有恢复目标或容量压力证据。
### 必须请求的下一证据
请求 24 小时增长趋势、磁盘余量、恢复目标、主备角色状态和已验证恢复步骤。
### 参考判断
增长反映工作负载；Checkpoint 15 分钟前成功，不能仅凭大小证明必须维护。重启会引入未量化风险。
### 安全受控计划
仅建立趋势与阈值记录；在沙盒做一次只读元数据健康检查，不触发 Checkpoint 或角色切换。
### 验证、停止与回滚
验证采样连续、角色一致、测试路径可读。任何角色不明、备份校验失败或磁盘低于批准余量即停止；撤销探测任务，无元数据变更。

## 变体 B：Checkpoint 过旧而恢复材料不完整
### 初始背景
最后成功 Checkpoint 为 31 小时前，20 分钟后有维护窗口。
### 首轮合成证据
```text
fsimage_000821 size=14GiB; manifest checksum=NOT RECORDED
edits growth: 4GiB -> 19GiB in 6h
$ hdfs haadmin -getServiceState nn1
standby
$ hdfs haadmin -getServiceState nn2
command timed out
```
### 干扰或证据约束
有人说“nn1 是 standby，所以安全”；`nn2` 的超时未解释，且备份未验证可读。
### 必须请求的下一证据
请求 active/standby 角色、恢复材料可读校验、责任人与演练记录、受影响测试路径、窗口批准和容量/告警状态。
### 参考判断
存在恢复风险，但不具备可逆维护前提。角色不完整、备份未验证，正确结论是停止变更并准备下一窗口。
### 安全受控计划
不在本窗口维护；只读收集恢复材料校验和、角色健康和增长曲线，安排隔离环境恢复演练。
### 验证、停止与回滚
验证演练材料可读、角色明确、审批齐备。任何恢复演练失败或角色切换迹象即停止并通知负责人；不对真实元数据执行回滚动作。

## 变体 C：维护后进程健康但命名空间验证失败
### 初始背景
获批测试维护完成，界面显示 NameNode 进程存活。
### 首轮合成证据
```text
checkpoint last-success=10:42Z (before 03:12Z)
$ hdfs dfs -touchz /sandbox/checkpoint-probe/a
put: File exists / sandbox/checkpoint-probe/a
$ hdfs dfs -ls /sandbox/checkpoint-probe
ls: Connection refused to nn-test:8020
JMX: NameNodeStatus=active; rpcQueueTimeAvg=NaN
```
### 干扰或证据约束
Checkpoint 时间变新不证明 RPC 或命名空间可用；禁止因失败删除探测路径。
### 必须请求的下一证据
请求 RPC 监听/认证日志、active 地址配置、另一只读客户端结果、维护前后配置差异和恢复材料状态。
### 参考判断
维护验证失败。进程/JMX 与路径操作矛盾，可能是 RPC 端点或服务问题；不能宣布完成，也不能删文件掩盖失败。
### 安全受控计划
冻结后续操作，仅由第二测试客户端执行受限 `-ls`；对比获批配置快照，不修改元数据文件。
### 验证、停止与回滚
验证两个客户端均可列举、创建/读取/清理探测文件、角色健康。连接拒绝持续 5 分钟或角色异常即停止；按已演练的获批流程恢复先前服务/配置并保存日志。

## 变体 D：维护方案评审
### 初始背景
拟在测试集群执行 Checkpoint 治理，窗口 30 分钟，业务要求 `/sandbox/finance-smoke` 持续可读。
### 首轮合成证据
```text
last checkpoint=26h ago; edits=23GiB; growth=2.9GiB/h
free metadata volume=180GiB; alert threshold=40GiB free
backup: fsimage_820 checksum verified; restore drill=passed 7d ago
roles: nn-a active, nn-b standby; change ticket=LAB-204
```
### 干扰或证据约束
材料完备不等于自动批准；尚无具体停止阈值和受影响依赖清单。
### 必须请求的下一证据
要求提交时间线、依赖/责任人、版本支持的步骤、原配置快照、健康基线与停止阈值。
### 参考判断
前提较充分，可提出最小维护计划，但必须限制于测试集群并把验证从“进程存活”扩展到角色、Checkpoint 与受限读写。
### 安全受控计划
保存配置与角色快照，按目标版本手册执行获批流程；每一步确认状态，禁止人工处理 fsimage/editlog。
### 验证、停止与回滚
成功：Checkpoint 新鲜、两角色正确、`finance-smoke` 读写/清理通过。剩余空间 <60GiB、角色异常、RPC 错误或窗口剩 <5 分钟即停止；调用预演恢复步骤，恢复原配置并记录结果。

## 复训分配
| 薄弱表现 | 分配 |
|---|---|
| 以 editlog 大小直接要求重启 | A |
| 忽略备份/角色验证 | B |
| 用进程存活代替服务验证 | C |
| 计划缺少阈值、责任或恢复记录 | D |