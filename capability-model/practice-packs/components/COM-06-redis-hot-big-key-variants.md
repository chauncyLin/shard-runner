# COM-06 Redis 热 Key、大 Key、内存与耐久性取舍：可执行变体练习包

> 所有实例、Key、命令统计和配置均为虚构非生产信息。逐轮按请求提供；禁止 `FLUSH*`、无范围删除或为性能关闭复制/AOF/RDB。

## 变体 A：热 Key
### 初始背景
测试缓存实例命令 P99 从 4ms 升至 130ms。
### 第一轮可提供证据
```text
INFO commandstats: get user:8472 calls=1.9M/min, usec_per_call=74
other GET keys combined=0.4M/min; MEMORY USAGE user:8472=420 bytes
CPU 89%; slowlog: GET user:8472 8–19ms; evicted_keys=0
```
### 所需下一证据
客户端/业务调用来源、Key TTL、分片路由、连接/网络趋势、正常访问基线和副本延迟。小对象也可以是热点。
### 参考判断
高频单 Key 与 CPU/延迟对齐，支持热 Key；它不是大 Key，未证明需要改淘汰策略。
### 受控计划
在合成数据只比较一项本地短 TTL 缓存或读请求分散方案。验证命令分布、P99、命中正确性、过期行为与副本 lag；命中错误、内存越限或延迟恶化即删除测试配置并恢复。

## 变体 B：大 Key 与删除风险
### 初始背景
批任务后延迟尖峰，有人提出 `DEL report:all`。
### 第一轮可提供证据
```text
MEMORY USAGE report:all = 612MB, type=hash, HLEN=9,800,000
slowlog: HGETALL report:all 1.8–3.4s; latency latest command 2.9s
GET QPS normal; maxmemory 71%; AOF rewrite pending
```
### 干扰信息
一个过期 Key 计数轻微上升。
### 参考判断
大型 hash 与全量读取强烈支持大 Key 操作成本；直接 `DEL` 可能阻塞。过期计数不足以解释。
### 合格方案
要求业务语义、访问模式、持久化/副本状态和数据重建路径。只在克隆实例比较分页读取或渐进迁移，验证数据校验、P99、AOF rewrite、复制 lag。不得在生产或无可恢复数据时删除。

## 变体 C：内存高不等于淘汰策略错误
### 初始背景
测试实例 used_memory 92%，值班要求改为 `allkeys-lru`。
### 第一轮可提供证据
```text
used_memory 14.7GB/16GB; evicted_keys=0; expired_keys stable
replication backlog rises after nightly RDB fork; copy-on-write 2.1GB
persistence: appendonly yes, last_bgsave_status=ok
```
### 必须追问的证据
maxmemory/当前策略、RPO、真实数据增长、fork 前后内存、副本/持久化恢复演练和业务可淘汰 Key 范围。不得为降内存改变耐久性。
### 参考判断与安全计划
持久化 fork/COW 是强候选，淘汰策略尚未被证明。隔离实例单变量调整测试数据规模或计划窗口，验证内存曲线、写入、AOF/RDB 和恢复；RPO 不满足、复制异常或内存护栏触发即回退。

## 变体 D：综合复盘
### 评分参考
对热 Key、大 Key、RDB fork 同窗出现的案例，分别列证据、未知项及最小实验。高分答案不把 `SCAN`、`DEL` 或淘汰策略作为默认修复，并写明数据校验、停止和恢复。

## 复训分配
| 薄弱表现 | 下次变体 |
|---|---|
| 热/大 Key 概念混淆 | A 或 B |
| 建议直接删除 | B |
| 忽略耐久性和 RPO | C |
| 无安全闭环 | D |