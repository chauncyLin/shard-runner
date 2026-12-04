# STO-02：NameNode 元数据与 Checkpoint 治理

**适用能力**：安全解释并检查 fsimage、editlog 与 Checkpoint，设计可逆的测试维护。  
**后续考核**：[STO-02](../../scenario-packs/storage-authority-pack.md#sto-02namenode-元数据与-checkpoint-治理)  
**独立练习证据包**：[STO-02 A/B/C/D 变体](../../practice-packs/storage/STO-02-namenode-metadata-checkpoint-variants.md)  
**学习前提**：完成 STO-01；理解命名空间和备份概念；仅限合成或获批非生产集群。

---

## 1. 学完后应能做到什么

学习者能说明 fsimage、editlog、Checkpoint 在恢复链路中的角色；用当前元数据状态、最后成功 Checkpoint、变化速率、恢复材料和维护范围判断是否具备维护前提；维护后验证 Checkpoint 新鲜度、NameNode 健康和受限路径读写。

## 2. 先判定可逆性，再安排维护

元数据维护不是“editlog 大了就重启”。按以下顺序工作：

1. **范围与阈值**：明确测试集群、获批窗口、当前 fsimage/editlog 状态和增长趋势。没有容量、恢复或窗口阈值，就不能宣称必须维护。
2. **恢复前提**：确认可用且可读的恢复材料、主备角色、责任人和恢复演练步骤。
3. **最小变更**：选择官方文档支持、只影响批准范围的流程；不手工编辑或删除元数据文件。
4. **闭环验证**：比较 Checkpoint 时间、NameNode 健康和限定测试路径的读写结果；异常时停止并按已批准步骤恢复。

## 3. 系统模型与术语

- **fsimage**是某一时点的命名空间镜像，包含目录、文件和块映射等元数据状态。
- **editlog**记录 fsimage 之后发生的命名空间编辑。它持续增长是观察项，不是单独的故障判定。
- **Checkpoint**把足够新的镜像与已处理编辑纳入恢复链路，降低恢复时需要重放的编辑范围。
- **新鲜度**是最后成功 Checkpoint 与当前时间、变化速率和既定恢复目标的关系，不能只用固定“多少小时”套所有环境。
- **维护影响范围**包括 NameNode 角色、依赖它的测试路径、窗口和回退责任。

## 4. 证据与解释

| 证据 | 用途 | 常见误读 |
|---|---|---|
| 当前 fsimage、editlog 状态/大小 | 判断恢复链路与增长压力 | 大小本身不等于立即风险 |
| 最后成功 Checkpoint 时间和结果 | 判断新鲜度、是否成功完成 | 只看计划时间、不看实际成功 |
| 命名空间变化速率 | 解释 editlog 增长是否符合工作负载 | 用单一快照推断趋势 |
| 备份、恢复材料和主备角色 | 验证变更可逆性 | “有文件”就等于可恢复 |
| 受限路径读写与 NameNode 健康 | 验证维护后的服务能力 | 仅看进程存活 |

检查命令、角色行为和流程以 [HDFS Architecture](https://hadoop.apache.org/docs/current/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html) 与 [HDFS Commands](https://hadoop.apache.org/docs/current/hadoop-project-dist/hadoop-hdfs/HDFSCommands.html) 中目标版本说明为准。

## 5. 决策表

| 情况 | 可得结论 | 下一步 |
|---|---|---|
| editlog 增长，但 Checkpoint 新鲜、恢复材料完整 | 需要观察，不必自动维护 | 建立趋势和阈值 |
| Checkpoint 过旧，恢复材料未验证 | 不具备变更前提 | 停止，先验证恢复和窗口 |
| Checkpoint 过旧，变化率高，恢复/角色/窗口均获批 | 可以拟定受控维护 | 定义健康、读写成功与异常停止标准 |
| 维护后进程健康但测试路径读写失败 | 维护未验证通过 | 停止后续动作，执行已批准恢复 |

## 6. 完整合成案例：有限窗口内的过旧 Checkpoint

**题面**：测试 NameNode 的 editlog 在 6 小时内由 4 GB 增至 19 GB；最后成功 Checkpoint 为 30 小时前。窗口为 20 分钟。团队提供一份 fsimage 备份，但尚未验证可读性；当前有一条 standby 角色说明，未确认其状态。

**推理**：增长率和过旧 Checkpoint 提示恢复风险上升，但备份与主备状态未验证，因此不满足可逆维护前提。“重启即可”不是证据。

**最小计划**：在窗口前只读确认 fsimage/editlog、最后成功 Checkpoint、变化率、备份校验与主备健康；明确受影响测试路径。仅当恢复步骤、责任人和停止阈值全部获批时，执行版本文档支持的流程。

**验证与回退**：完成后，Checkpoint 时间应更新，NameNode 健康应正常，`/sandbox/checkpoint-probe` 的受限创建、读取和清理应成功。若 Checkpoint 不新鲜、角色异常或读写失败，立即停止，不删除/编辑任何元数据文件，按预先验证的恢复步骤恢复并保存日志。

## 7. 常见误区和安全边界

- 手工删改 fsimage 或 editlog。
- 没有恢复材料就开始维护。
- 以进程活着代替命名空间读写验证。
- 忽略主备角色和维护影响范围。
- 在生产命名空间或真实数据集上练习。

## 8. 渐进练习与变体

### A：基础识别
用一段话说明 fsimage、editlog、Checkpoint 的先后关系和各自作用。

### B：相邻症状
editlog 很大但 Checkpoint 刚成功，是否立即维护？列出需要的变化率、恢复目标和容量证据。

### C：干扰与约束
Checkpoint 过旧，但备份未验证且窗口只剩 10 分钟。写出停止决定、缺口及下一次窗口前要完成的验证。

### D：综合复盘
提交测试维护方案：基线、角色、恢复材料、受限范围、步骤、成功指标、异常停止条件与回退记录。

## 9. 权威阅读与版本锁定

- [Apache Hadoop HDFS Architecture](https://hadoop.apache.org/docs/current/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html)
- [Apache Hadoop HDFS Commands](https://hadoop.apache.org/docs/current/hadoop-project-dist/hadoop-hdfs/HDFSCommands.html)

执行时锁定目标 Hadoop 版本并记录检索日期；实际流程必须遵循该版本的官方资料和获批运行手册。