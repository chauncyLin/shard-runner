# STO-07 Alluxio 缓存、短路读与 UFS 映射：可执行变体练习包

> 所有挂载、指标、命令输出均为合成非生产数据。只变更获批 `/sandbox` 测试挂载的一项缓存策略；不改生产挂载。引导者逐轮给证据，不能先展示判断。

## 变体 A：一次性扫描的低命中
### 初始背景
`/sandbox/hot/events` 开启缓存后命中率仅 18%，有人要求扩大缓存容量。
### 首轮合成证据
```text
alluxio fs mount | grep events
/sandbox/hot/events -> ufs://lab/events (READWRITE)
cache hit=18%; UFS read=1.7TiB/h; read p95=450ms -> 440ms
request log: 80% unique dt partitions; 20% repeats dimension files
short-circuit: disabled (remote client topology)
```
### 干扰或证据约束
挂载正确并不说明工作负载适合缓存；远程客户端条件下短路读不适用。
### 必须请求的下一证据
请求访问序列/重用间隔、`dimension` 路径映射、缓存容量/驱逐、同并发基线和数据读取校验。
### 参考判断
低命中主要可由一次性分区扫描解释，不支持容量不足。短路读不能作为改进前提；重复维表才是候选测试对象。
### 安全受控计划
保持 events 不变，仅对获批 `dimension` 测试挂载应用一项策略并重放相同重复访问序列。
### 验证、停止与回滚
验证命中、p95、UFS 流量和数据校验同时改善。命中提升但 p95 恶化、UFS 一致性告警或容量超预算即停止；驱逐测试缓存并恢复原策略。

## 变体 B：高命中但端到端无改善
### 初始背景
团队报告命中率 92%，但查询仍慢，要求打开短路读。
### 首轮合成证据
```text
hit=92%; UFS read=0.1TiB/h; read p95=310ms -> 305ms
end-to-end job p95=4.8s -> 4.7s
compute stage=3.9s; network RTT=6ms; client and worker different hosts
short-circuit config=true; runtime status=not eligible
```
### 干扰或证据约束
配置存在不等于生效；缓存读已快不代表计算阶段会缩短。
### 必须请求的下一证据
请求阶段耗时、客户端/工作节点位置、运行时短路状态原因、CPU/排队指标和同工作负载对照。
### 参考判断
缓存命中有效但不是端到端瓶颈；短路读不具备条件。应转向计算/调度证据，不能为追求指标修改部署。
### 安全受控计划
不改短路配置，在固定数据与并发下采集阶段时间线；缓存策略保持原样。
### 验证、停止与回滚
验证缓存可读、阶段归因完整。若出现读错误、配置范围越界或 p95 >5s 即停止；撤销探测，不改挂载/缓存。

## 变体 C：低命中与可疑映射
### 初始背景
测试挂载低命中、UFS 高，缓存预算仅 20GiB。
### 首轮合成证据
```text
client path=/sandbox/data/metrics; expected mount=/sandbox/hot/metrics
alluxio fs mount: /sandbox/hot/metrics -> ufs://lab/metrics-v2
client resolved UFS=ufs://lab/metrics-v1; hit=4%; UFS read=900GiB/h
cache capacity=20GiB used=18GiB; p95=780ms
```
### 干扰或证据约束
不能用扩大容量掩盖 v1/v2 映射不一致；不得修改未批准的 `/sandbox/data` 路径。
### 必须请求的下一证据
请求客户端路径配置来源、权限/解析日志、v1/v2 数据一致性、获批测试挂载和最小可重放对象。
### 参考判断
首先是实际访问路径与预期挂载不一致候选，容量证据不足。先解决映射验证，再评估缓存。
### 安全受控计划
在获批 `hot/metrics` 单文件上验证解析/可读性，不改变容量或策略；固定一次重复读取。
### 验证、停止与回滚
验证实际路径映射到预期 UFS、读取校验一致。解析仍指向 v1、权限失败或容量 >20GiB 即停止；恢复客户端测试配置、驱逐测试对象。

## 变体 D：缓存优化复盘
### 初始背景
报告称“缓存加速 60%”，准备推广到所有挂载。
### 首轮合成证据
```text
before: repeat rate unknown; p95=600ms
after: p95=240ms; hit=76%; UFS read down 55%
changes: policy=READ, cache size=20->80GiB, client concurrency=8->2
validation: one file read; no eviction/restore record
```
### 干扰或证据约束
三项变量同时变化，单文件读取不足以说明一致性/长期效果；80GiB 是否有预算未知。
### 必须请求的下一证据
输出事实和未知项；请求访问模式、固定并发对照、容量预算、驱逐结果、挂载映射、代表性校验和恢复步骤。
### 参考判断
结果有正向信号但不可归因或推广。需要单变量实验和回滚/驱逐演练，不能扩展到全部挂载。
### 安全受控计划
回到原并发和 20GiB，在单一测试挂载固定工作负载，仅比较缓存策略；保存映射/策略快照。
### 验证、停止与回滚
成功要求 p95/UFS/命中改善、校验正确、容量合规且驱逐后可回到基线。失败或一致性风险即停止；恢复原策略/映射、驱逐测试缓存。

## 复训分配
| 薄弱表现 | 分配 |
|---|---|
| 把低命中等同容量不足 | A |
| 把配置等同短路读生效 | B |
| 未核对实际 UFS 映射 | C |
| 多变量后直接推广 | D |