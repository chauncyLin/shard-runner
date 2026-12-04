# STO-06 HDFS 扩容与机架感知副本：可执行变体练习包

> 仅按需展示合成证据。所有节点、机架和文件均为非生产测试数据。只可纳入批准节点，不得修改全局副本策略或用全量均衡掩盖拓扑错误。

## 变体 A：容量增加与拓扑验证
### 初始背景
测试节点 `dn-new-1` 已加入，团队称扩容完成。
### 首轮合成证据
```text
capacity available: 40TiB -> 48TiB
$ hdfs dfsadmin -report | grep -A2 dn-new-1
Last contact=2s; DFS Remaining=8TiB; rack=/rack-b
policy: replication=3; test file=/sandbox/rack-check/a
blk_101 locations: dn-a1(/rack-a),dn-new-1(/rack-b),dn-c1(/rack-c)
```
### 干扰或证据约束
节点健康与容量增加都成立，但仍须确认块位置与批准拓扑一致，不得从单一指标宣布完成。
### 必须请求的下一证据
请求批准节点清单、映射配置来源、受控文件读回/校验、复制健康和扩容前容量基线。
### 参考判断
容量、健康、映射和受控块跨机架一致，扩容测试通过候选；仍只代表测试文件/范围，非全局保证。
### 安全受控计划
不再加节点，仅用第二个新建 `/sandbox` 文件复测相同策略和读回。
### 验证、停止与回滚
验证两文件跨机架、读取校验通过、无欠副本。映射不一致、节点心跳异常或未批准节点被影响即停止；按流程移出新节点/还原测试拓扑。

## 变体 B：容量成功但副本同机架
### 初始背景
扩容后可用容量提升 20%，写入测试文件却未跨机架。
### 首轮合成证据
```text
dn-new-1 configured rack=/rack-a
blk_210: dn-a1(/rack-a),dn-a2(/rack-a),dn-new-1(/rack-a)
target: at least one replica outside /rack-a
heartbeat all nodes <5s; under-replicated=0
```
### 干扰或证据约束
副本数和心跳均健康，不能据此忽略故障域失败；禁止先跑 Balancer。
### 必须请求的下一证据
请求 `dn-new-1` 物理/批准机架、拓扑脚本输出、策略配置、其他健康机架可用节点与块位置。
### 参考判断
故障域未满足。原因可能是节点映射、策略或可用节点限制；容量/心跳不能替代拓扑正确性。
### 安全受控计划
停止加入节点和数据移动，仅在测试配置中核对/修正获批映射后，以新测试文件复测。
### 验证、停止与回滚
验证映射、策略、块位置三者一致且文件可读。映射来源不明、影响未批准节点或复制健康下降即停止；还原先前拓扑并移出测试节点。

## 变体 C：机架无健康节点的约束
### 初始背景
仅 `dn-new-2` 获批准入 `/rack-b`，但 `/rack-c` 当前无健康 DataNode。
### 首轮合成证据
```text
approved: dn-new-2 only; dn-new-2 heartbeats=3s; rack=/rack-b
rack-a healthy nodes=3; rack-c: dn-c1 decommissioned, dn-c2 last contact=480s
policy replication=3; test file size=512MiB
cluster under-replicated=6 (unrelated paths)
```
### 干扰或证据约束
三副本策略不等于当前能实现三个独立健康机架；欠副本来自未关联路径，不能擅自修复。
### 必须请求的下一证据
请求批准的可接受放置预期、节点状态责任人、测试路径块位置、容量和是否允许延期。
### 参考判断
缺少健康机架，不能把跨三机架作为通过标准，也不能改变全局策略。安全选择是限定验证或延期，记录约束。
### 安全受控计划
只验证 `dn-new-2` 的加入、容量和在现有健康故障域下的受控写读；不启动重平衡、不处理无关欠副本。
### 验证、停止与回滚
验证节点健康、测试读回和实际块位置被准确记录。出现复制恶化、dn-new-2 异常或预期未获批即停止；移出该节点并恢复拓扑快照。

## 变体 D：扩容验收复盘
### 初始背景
验收报告写“容量 +30%，扩容成功”，但客户要求故障域证明。
### 首轮合成证据
```text
before/after available=30/39TiB; approved nodes=dn-n1,dn-n2
mapping file: dn-n1=/rack-b; dn-n2=missing
sample blocks: 5 files, 4 have all replicas /rack-a
read checks=5/5; replication health=green
no node removal or topology rollback record
```
### 干扰或证据约束
读成功和绿灯不证明机架策略；样本显示映射缺失却没有变更记录。
### 必须请求的下一证据
提交范围、映射来源、策略、每个样本块位置、节点健康/容量、批准和回退责任人。
### 参考判断
容量/可读性通过，机架感知验收失败。须修复并重新验证，不可用 Balancer 或“更多样本”回避映射缺失。
### 安全受控计划
冻结新增节点和移动；在独立测试配置补全 `dn-n2` 映射，使用新文件按同一策略检查。
### 验证、停止与回滚
成功为映射完整、样本跨获批机架、读回/复制健康正常。任一未批准变更、节点异常或放置不合格即停止；恢复旧映射并按批准步骤移出节点。

## 复训分配
| 薄弱表现 | 分配 |
|---|---|
| 只看容量/心跳 | A |
| 用 Balancer 解决拓扑错误 | B |
| 忽略可用故障域约束 | C |
| 验收缺少映射、块位置或回退 | D |