# COM-04 Elasticsearch Yellow/Red 与慢查询：可执行变体练习包

> cluster、索引、节点和快照名称均为虚构非生产数据。引导者不得先出示判断；禁止删索引、全局关闭分配或在无已验证快照时开展恢复性操作。

## 变体 A：Yellow 的分配原因
### 初始背景
测试集群在 14:00 变为 Yellow，搜索仍可返回结果。
### 第一轮可提供证据
```text
health: yellow; active_primary_shards=18, unassigned_shards=6
allocation explain: cannot allocate replica: disk watermark exceeded on data-2
cat nodes: data-2 disk.used_percent=92; data-1=61, data-3=58
last snapshot: SUCCESS 13:30; primaries all assigned
```
### 所需下一证据
受影响 index/shard、磁盘增长和节点事件、分配筛选/水位设置、快照可恢复性和业务副本要求。Yellow 不等于无影响。
### 参考判断
副本因磁盘水位未分配是最强解释；primary 已分配降低立即读写不可用风险，但副本保护不足。禁止通过删索引或关闭分配“变绿”。
### 受控计划
在测试节点单变量恢复已批准容量/水位条件，验证 allocation explain、replica 数、搜索样本与快照恢复演练。主分片状态恶化、快照不可读或范围不明即停止，恢复原测试节点配置。

## 变体 B：Green 也能慢
### 初始背景
集群 Green，但 dashboard 搜索 P95 从 700ms 到 6.4s。
### 第一轮可提供证据
```text
slow log: terms aggregation on customer_id, took 5.8–7.1s
node-1 heap 82%, old GC stable; merge time rises with ingest 5x
profile: aggregation collector dominates; shard allocation unchanged
```
### 干扰信息
凌晨发生过一次副本重分配，现已结束。
### 必须补充的证据
查询范围/字段基数、正常 profile、写入与 merge 时间线、同索引其他查询、mapping 和索引设置变更。不能调 allocation 或在线改 mapping。
### 合格方案
在测试索引用固定时间范围和一项查询改写进行 profile 对比，验证命中/聚合结果、P95、heap、merge 与写入错误。超出护栏即撤回测试查询/设置。

## 变体 C：Red 与恢复前提不足
### 初始背景
测试集群 Red，某 primary 未分配；有人要求立刻强制恢复。
### 第一轮可提供证据
```text
allocation explain: primary shard [events][2] last node left
snapshot repository: latest SUCCESS is 9 days old; restore rehearsal unknown
application: index contains 3 days test events
```
### 必须追问的证据
节点暂离/磁盘/分配过滤、业务可接受数据窗口、快照内容及可读性、批准恢复负责人。不得把 Red 等同永久丢失，也不得无快照强制破坏性处理。
### 参考判断与安全计划
首要任务是数据可用性风险与恢复可行性确认。冻结无关变更，先在隔离集群演练可用快照恢复；仅在批准后选择单一路径。恢复失败、范围扩大或数据完整性无法校验即停止并升级恢复流程。

## 变体 D：综合审查
### 任务与评分参考
针对 Yellow、写入高峰与慢聚合同时发生的合成时间线，写出分片风险线和查询性能线、快照前提、禁止操作、每步验证、停止和恢复。高分答案不以颜色或单条慢日志直接定因。

## 复训分配
| 薄弱表现 | 下次变体 |
|---|---|
| 不读 allocation explanation | A |
| 健康色与慢查询混为因果 | B |
| 缺少快照恢复前提 | C |
| 处置无验证/回滚 | D |