# CMP-06：Celeborn Shuffle 稳定性与磁盘保护

**适用能力**：用分区、限流、Worker 磁盘、失败与重试证据提升测试 Shuffle 稳定性。  
**后续考核**：[CMP-06](../../scenario-packs/compute-authority-pack.md#cmp-06celeborn-shuffle-稳定性)  
**独立练习证据包**：[CMP-06 A/B/C/D 变体](../../practice-packs/compute/CMP-06-celeborn-shuffle-stability-variants.md)  
**前提**：仅限测试作业与批准 Worker 指标。

---

## 1. 系统模型与目标

Celeborn 将 Shuffle 数据由客户端写入 Worker 并在下游读取。分区分布决定热点；速率限制保护网络、Worker 与磁盘；Worker 可用容量、使用率和 I/O 压力影响写入成功与重试。稳定性目标同时包含成功率、延迟和磁盘保护，不能只追求吞吐。

## 2. 证据解释与诊断

| 证据 | 用途 | 不能推断 |
|---|---|---|
| 分区大小、写入速率 | 是否有热点或突发 | 磁盘已安全 |
| rate limit 与客户端吞吐 | 保护是否被绕开/过紧 | 根因必是网络 |
| Worker capacity、free space、I/O pressure | 是否接近容量/设备边界 | 可安全清空数据 |
| failure、retry、fetch/write latency | 失败位置与用户影响 | 哪个配置应改变 |

按测试作业和同一时间窗关联。若失败集中于磁盘使用率高的 Worker，且 retry 与 write latency 同涨，容量/压力假设优先。若单一 partition 极大而 Worker 容量正常，先验证数据分布。速率限制触发不等于错误，应结合保护指标和排队延迟判断。

## 3. 安全与受控优化

禁止清空 Worker 磁盘，禁止忽略容量保护或把未限制的负载接入测试集群。一次只调整一个有证据支撑的变量：测试作业分区、已获批速率上限或磁盘水位配置。记录原值、目标 Worker、测试 job ID 和基线。

通过标准：Shuffle 成功率、P95 latency 和磁盘保护指标均在验证窗口内达标。停止条件：低于最小可用容量、失败率上升、影响非测试工作负载或重试风暴。回滚恢复原限流/分区配置，等待测试数据按保留策略清理，不手工删除 Worker 数据。

## 4. 完整合成案例

测试 job `fact-join-lab` 出现 18% Shuffle retry。证据显示 2,000 个 partition 中 7 个占 46% 数据；热点 Worker 磁盘使用 88%（保护阈值 90%），write P95 由 120 ms 增至 2.4 s。限流未触发。

先不清盘。保留其他设置，仅把测试作业分区策略调整以拆分 7 个热点。验证 20 分钟：成功率 99.95%，P95 310 ms，Worker 峰值 76%，无新的 retry。若峰值再次接近 90% 或成功率下降，立即停止并恢复原测试作业配置。结论是热点分区和容量压力的组合，非“磁盘坏了”。

## 5. 常见错误

- 用删除 Worker 文件换取短暂空间。
- 只看平均延迟，不看重试和水位。
- 同时调分区、限流与容量阈值。
- 让测试作业占满 Worker 以“压力测试”。

## 6. 渐进练习与变体

- **A**：说明成功率、延迟、磁盘水位为何必须一起通过。
- **B**：磁盘使用 45%，但单分区写入速率极高且 retry 上升。优先假设什么？
- **C**：既有热点分区又接近保护阈值，只能选一个变量。写出选择理由和停止线。
- **D**：为一次稳定性复盘写范围、证据链、限制、验证结果和回滚记录。

## 7. 官方资料与版本锁定

- [Celeborn documentation](https://celeborn.apache.org/docs/latest/)
- [Celeborn configuration](https://celeborn.apache.org/docs/latest/configuration/)
- [Celeborn monitoring](https://celeborn.apache.org/docs/latest/monitoring/)

锁定 Celeborn 版本、Worker 容量阈值、配置键和检索日期。升级或改变保护水位后，重新验证指标与回滚步骤。