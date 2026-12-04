# COM-04：Elasticsearch Yellow/Red 与慢查询

**适用能力**：以 cluster health、分片分配、节点资源、段合并和慢查询证据诊断恢复风险与查询退化。  
**后续考核**：[COM-04](../../scenario-packs/component-authority-pack.md#com-04elasticsearch-yellowred-与慢查询)  
**独立练习证据包**：[COM-04 A/B/C/D 变体](../../practice-packs/components/COM-04-elasticsearch-health-slow-query-variants.md)  
**边界**：只在合成或批准非生产索引操作。禁止删除索引、全局关闭分配或在无可用快照时执行恢复性操作。

## 1. 学习目标

1. 解释 primary/replica shard、节点角色、allocation、segment/merge 与 cluster health 的关系。
2. 区分 Yellow（副本未完全分配）和 Red（至少一个主分片未分配）所提示的待验证可用性风险。
3. 用 allocation explanation、节点资源、索引/分片统计和 slow log 证明问题，而不以颜色或单一慢查询直接定因。
4. 在测试索引上恢复健康或验证查询优化，并具备快照和回滚路径。

## 2. 系统模型与诊断方法

文档先写入主分片，再复制到 replica；cluster state 决定分片可分配位置。Yellow 可能仍可读写 primary 数据，但副本保护不足；Red 可能影响部分数据可用性。分片不能分配的原因包括磁盘水位、节点离开、分配筛选、分片副本数或恢复限制。查询性能还受映射、分片数、段数量与 merge、缓存、节点 CPU/堆和磁盘影响。

界定 `cluster、index、shard、时间窗、业务读写影响、健康基线、快照状态`。先保护数据：确认主分片、快照和分配原因，再评估查询。将“集群黄色”和“查询慢”作为关联待验证，而不是天然的因果关系。

## 3. 证据逐项解释

| 证据 | 回答的问题 | 不能单独证明 | 下一步 |
|---|---|---|---|
| cluster health、index/shard health | 影响范围和 primary/replica 状态 | 未分配原因 | allocation explain |
| allocation explain、节点过滤/水位 | 为什么特定分片未分配 | 节点资源根因 | 对照节点磁盘、角色和事件 |
| 节点 CPU、JVM heap、GC、磁盘/网络 | 是否存在资源压力 | 哪条查询造成压力 | 查看慢查询、线程池和时间窗 |
| segment/merge、refresh、写入速率 | 后台工作是否竞争资源 | mapping/查询一定有问题 | 对比正常窗口 |
| slow log、profile、查询延迟 | 哪种查询/阶段变慢 | 集群健康异常为原因 | 比较索引、路由和资源 |

## 4. 诊断决策表

| 组合 | 候选方向 | 排除项 | 安全下一步 | 禁止动作 |
|---|---|---|---|---|
| Yellow，replica 未分配，磁盘水位触发 | 容量/水位阻止副本 | 筛选规则、节点离开 | 在测试集群复核水位与分配规则 | 全局关闭分配或删索引 |
| Red，primary 未分配 | 数据可用性风险 | 快照可恢复性、节点暂离 | 停止无关变更，确认快照和原因 | 无快照强制破坏性恢复 |
| 慢日志集中于聚合，heap/CPU 升高 | 查询/聚合工作集压力 | merge、其他流量 | 用测试索引 profile 与限制范围验证 | 直接在线改 mapping |
| merge 与写入上升，读 P95 恶化 | 后台合并竞争 | 分片分配、单查询回归 | 对齐写入与 merge 窗口 | 只优化查询忽略写入 |

## 5. 受控变更、验证、停止与回滚

变更前保存 cluster/index/shard 状态、allocation 解释、节点与 segment 指标、查询样本、索引设置/mapping、快照及恢复演练记录。先在测试索引验证一个变量，如受限查询改写、候选分片设置或批准的恢复步骤。成功需同时满足：目标分片健康，查询 P95/错误率改善，样本数据可检索且快照恢复路径有效。

若主分片风险扩大、快照无法验证、错误率上升、写入/merge 超护栏或越过批准范围，立即停止。恢复原查询、测试索引设置或路由；不得以删除数据替代回滚。

## 6. 合成案例：Yellow 与聚合慢查询同时出现

测试集群 14:00 起 Yellow。两个索引的 replica 未分配，allocation explain 指向一个数据节点超过磁盘水位；primary 均已分配，最近快照成功。仪表盘 P95 从 1.2 秒到 8 秒，slow log 显示大范围 terms aggregation；节点 merge 时间和写入在同窗上涨。

先把副本保护风险与查询退化分开：在批准流程下只恢复测试节点容量/分配条件，并验证 replica 恢复；另在测试索引用固定时间范围和字段基数对比聚合。不得因 Yellow 删除索引，也不得关闭全局分配。成功是 health、查询、数据可检索和快照恢复均通过；任一失败即回到原设置并记录。

## 7. 常见误区

1. 把 Yellow 说成“没有影响”或把 Red 说成已确定数据永久丢失。
2. 不读 allocation explanation 就调整分片或节点。
3. 以单次搜索耗时代替同窗 P95 与资源趋势。
4. 无快照时尝试恢复性操作。
5. 通过删索引或全局关闭分配让状态“变绿”。

## 8. A/B/C/D 变体练习

### A：基础识别
解释 Yellow/Red 分别还需要哪些证据，列出最小只读命令类别和其目的。

### B：相邻症状
cluster 为 Green 但查询慢。说明为何不应先调 allocation，并写出慢日志、profile、merge 的证据链。

### C：干扰与约束
Yellow、磁盘水位和查询慢同时出现，只有已验证快照可用。设计两条隔离验证线、停止条件与回滚。

### D：综合复盘
为合成案例写变更记录：范围、风险、快照前提、每一步验证、健康/查询/可用性成功条件及失败恢复。

**熟练门槛**：至少三种不同变体，含 C 或 D；平均至少 10/12，并能主动写明未知项与回滚。

## 9. 官方资料与版本锁定

- [Elasticsearch reference](https://www.elastic.co/guide/en/elasticsearch/reference/current/index.html)
- [Cluster health API](https://www.elastic.co/guide/en/elasticsearch/reference/current/cluster-health.html)
- [Diagnose unassigned shards](https://www.elastic.co/guide/en/elasticsearch/reference/current/diagnose-unassigned-shards.html)
- [Search profiling](https://www.elastic.co/guide/en/elasticsearch/reference/current/search-profile.html)
- [Snapshot and restore](https://www.elastic.co/guide/en/elasticsearch/reference/current/snapshot-restore.html)

来源版本：Elasticsearch `current` 文档；检索日期：2025-02-14。发布时锁定部署版本并重新审校 API、默认值和恢复流程。