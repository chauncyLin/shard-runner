# COM-07 Nebula Graph 扩容、容量与查询诊断：可执行变体练习包

> 图空间、节点、partition 与 nGQL 均为虚构获批沙盒信息。引导者逐轮给证据；禁止全量扩容、未验证副本即改拓扑，或将扩容视为默认查询优化。

## 变体 A：遍历扇出
### 初始背景
测试图查询 P95 从 180ms 升至 7.2s。
### 第一轮可提供证据
```text
PROFILE: Expand(All) rows 1.2k→9.4M; Filter placed after two-hop expansion
storaged CPU 48–60%; disk 52%; partition leaders balanced
query parameter start_vid=celebrity_778
```
### 所需下一证据
nGQL 全文与参数分布、正常计划、边类型/方向、限制条件、同窗 graphd/storaged 指标。不能因延迟高先加节点。
### 参考判断
扇出和过滤位置支持查询选择性不足；拓扑均衡与资源未饱和削弱容量候选。
### 受控计划
仅在副本 space 比较限制边类型/起点或提前过滤的一项改写，验证结果集不变量、profile 行数、P95 与节点负载。结果差异、错误上升或突破范围即恢复原查询。

## 变体 B：leader/容量倾斜
### 初始背景
写入延迟上升，团队建议加入三台节点。
### 第一轮可提供证据
```text
storaged-2 disk=88%, write P95=1.9s; others disk=52–57%, P95=0.4s
leaders: storaged-2=1,870; storaged-1=610; storaged-3=590
replica health: all spaces 3 replicas; network baseline
```
### 干扰信息
一条复杂读查询在同一小时失败两次。
### 必须补充的证据
各 partition 大小/增长、leader 分布历史、失败查询错误、扩容/迁移计划、容量水位与批准节点。不能拿单读失败证明写入根因。
### 参考判断
leader 和容量倾斜更符合写延迟；新增节点仍需分阶段迁移/观察，不能保证立即平衡。
### 合格方案
先在克隆拓扑模拟批准节点加入或 leader/数据分布变更的一项，验证 leader、容量、写 P95、副本健康和读样本。副本异常、迁移错误或磁盘护栏触发即停止并恢复原测试拓扑。

## 变体 C：副本不完整时扩容
### 初始背景
拟在测试 space 扩容，发现一个 partition 副本缺失。
### 第一轮可提供证据
```text
SHOW PARTS: part 91 peers=2/3; lost peer storaged-4 after maintenance
metad log: heartbeat missing 8m; snapshot/recovery rehearsal unknown
capacity still 42% free
```
### 必须追问的证据
节点维护状态、part 91 业务范围、恢复路径、现有成员健康与拓扑变更兼容性。容量充足不消除副本风险。
### 参考判断与边界
先保护副本和确认恢复，扩容应暂停。仅在隔离环境演练恢复/副本补齐路径并验证 peers、读写样本及数据校验；任何副本继续减少或恢复未验证即停止并升级。

## 变体 D：方案评审
### 评分参考
交付拓扑、容量、查询三线时间图，标明事实/假设，提出只读证据、分阶段变更、验证、停止和回滚。高分答案有明确 space、节点、partition 和负责人范围。

## 复训分配
| 薄弱表现 | 下次变体 |
|---|---|
| 见慢查询即扩容 | A |
| 忽略 leader 倾斜 | B |
| 副本风险下仍变更拓扑 | C |
| 范围或回滚不可追溯 | D |