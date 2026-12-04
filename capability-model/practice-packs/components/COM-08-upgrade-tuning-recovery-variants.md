# COM-08 组件升级、调参与恢复：可执行变体练习包

> 以下版本、配置和记录是虚构非生产变更材料。每题必须绑定一个组件与版本；禁止无备份升级、无界发布或以生产试错代替预演。

## 变体 A：兼容性未知的升级
### 初始背景
拟将沙盒 Elasticsearch 8.10 升至 8.13，申请写“可滚动升级”。
### 第一轮可提供证据
```text
inventory: 3 data nodes, 2 ingest clients, custom snapshot plugin
health green; disk 68%; last snapshot SUCCESS
proposal lacks plugin compatibility matrix, client versions, rollback point
```
### 所需下一证据
官方目标版本兼容矩阵、插件/客户端兼容性、索引/存储迁移影响、快照恢复演练、当前/目标配置差异和批准维护窗口。Green 与成功快照不等于可回滚。
### 参考判断
信息不足以批准滚动升级。必须先证明具体版本路径与数据恢复路径；不可逆元数据变化会改变回滚方案。
### 受控计划
在克隆集群按一个节点/一个阶段演练，记录健康、查询、索引、快照恢复与客户端连通性。任一兼容性失败、健康退化或恢复未通过即停止，按已演练路径恢复版本/数据。

## 变体 B：参数调优没有基线
### 初始背景
团队要求把 Kafka `num.network.threads` 从 3 改为 12，“解决吞吐低”。
### 第一轮可提供证据
```text
produce P95=18ms, consumer lag flat; network utilization=22%
broker CPU 78%, request queue P95=4ms; disk await=76ms
no before/after SLO, no broker-specific baseline
```
### 干扰信息
上周另一集群调整该参数后吞吐增加。
### 参考判断
当前证据不支持网络线程是瓶颈；跨集群经验不是因果证据。先补充请求类型、磁盘、CPU、队列和负载基线。
### 合格方案
在单一沙盒 broker/测试流量下只改该参数，预设吞吐、P95、错误、CPU/磁盘、ISR 成功/停止阈值。失败即恢复原值并记录结果；不得同时调批量、复制或磁盘。

## 变体 C：恢复路径不能只写“回滚”
### 初始背景
Doris 测试升级计划写“失败时降级”，但升级包含元数据迁移。
### 第一轮可提供证据
```text
precheck: metadata migration one-way
backup exists but restore runbook is 6 months old; no rehearsal
plan has no traffic isolation or topology recovery sequence
```
### 必须追问的证据
准确版本、迁移不可逆范围、备份完整性、恢复时间/RPO、FE/BE 顺序、数据与查询校验。软件包降级不是数据恢复。
### 参考判断与边界
方案缺乏可验证的版本、数据、拓扑三条恢复路径。先演练恢复再继续；恢复超 RTO、校验失败或路径不完整即停止变更审批。

## 变体 D：变更评审
### 任务与评分参考
为一个指定组件版本写分阶段计划：前置证据、基线、阶段门、观察窗口、成功/停止阈值、版本/数据/拓扑回滚和恢复验证。高分答案量化护栏并说明何时不能回滚版本而必须恢复数据。

## 复训分配
| 薄弱表现 | 下次变体 |
|---|---|
| 未锁定组件版本/兼容性 | A |
| 无基线即调参 | B |
| 将回滚等同降级 | C |
| 阶段门或验证缺失 | D |