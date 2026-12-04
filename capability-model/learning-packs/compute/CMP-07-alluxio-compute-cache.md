# CMP-07：Alluxio 计算缓存收益验证

**适用能力**：以热数据、命中率、延迟、UFS 读取与挂载映射判断缓存是否有效。  
**后续考核**：[CMP-07](../../scenario-packs/compute-authority-pack.md#cmp-07alluxio-计算缓存)  
**独立练习证据包**：[CMP-07 A/B/C/D 变体](../../practice-packs/compute/CMP-07-alluxio-compute-cache-variants.md)  
**前提**：测试 mount 与合成访问负载。

---

## 1. 系统模型与目标

客户端经 Alluxio mount/namespace 读取数据；缓存层命中时可减少对 Under File System（UFS）的读取。收益取决于访问是否重复、工作集是否容纳、读取模式、缓存策略和挂载映射。命中率本身没有业务上下文：顺序只读的大工作集可能命中低但正常，命中高也不一定缩短端到端作业。

目标是在测试 mount 上量化前后收益，并证明回退后行为可预期。

## 2. 证据与推理

| 证据 | 回答的问题 | 不能单独证明 |
|---|---|---|
| 热数据访问次数、重用间隔、工作集大小 | 是否值得缓存 | 挂载已正确映射 |
| cache hit/miss、eviction | 缓存是否实际参与 | 作业总体更快 |
| 客户端/作业 latency | 用户侧收益 | UFS 压力已减少 |
| UFS read bytes/ops | 回源是否下降 | 缓存数据正确 |
| mount URI 与路径映射 | 读到哪个测试数据源 | 可以修改生产映射 |

比较必须固定输入、读取并发和缓存预热规则。若 hit rate 低且 UFS read 高，先检查热数据判定、路径映射和工作集，不应直接扩大缓存。若 hit rate 高而作业不快，检查是否瓶颈在 CPU、Shuffle 或下游。

## 3. 安全、验证与回滚

禁止改生产 mount 或默认假定缓存有收益。创建带 run ID 的测试 mount/目录，记录原缓存指令和映射。实验可先跑冷缓存基线，再按明确规则预热、重复相同读取；仅改变一个缓存策略或数据集。

成功阈值例：在相同工作负载中 P95 读取延迟下降 25%，UFS bytes 下降 50%，无数据校验差异且缓存容量不超过配额。停止条件：路径映射错误、驱逐导致其他测试异常、UFS 负荷上升、校验失败。回滚恢复原缓存指令/测试 mount，复跑一次确认回到基线，并清理 run ID 数据。

## 4. 完整合成案例

`feature-build-lab` 每小时读取 120 GiB，其中 82 GiB 在 15 分钟内被三次重读。冷缓存基线 P95 读取 4.0 s、UFS read 360 GiB、hit rate 0%。在测试 mount 预热这 82 GiB，保持查询、并发和数据版本不变，P95 变为 1.6 s、UFS read 118 GiB、hit rate 71%，结果 checksum 一致。

随后恢复原缓存指令并清理测试 cache，重复读取 P95 回到 3.9 s、UFS read 355 GiB。结论只适用于该热点访问模式和测试容量；若工作集扩大或重用消失，需重新验证，不能改生产映射。

## 5. 常见错误

1. 将 cache hit rate 作为唯一成功指标。
2. 未核对 mount 映射就解释 UFS 流量。
3. 用预热后的结果和冷缓存基线混比。
4. 修改生产路径以进行“快速验证”。

## 6. 渐进练习与变体

- **A**：解释 hit rate、UFS reads 与端到端延迟的区别。
- **B**：hit rate 90%，作业耗时不变。列出两类非缓存瓶颈。
- **C**：热数据占容量 95%，同时有驱逐。给出测试范围、停止线和回退方案。
- **D**：审阅缓存收益报告，补齐输入一致性、映射、容量和回退后行为证据。

## 7. 官方资料与版本锁定

- [Alluxio documentation](https://docs.alluxio.io/)
- [Alluxio metrics](https://docs.alluxio.io/os/user/stable/en/operation/metrics.html)
- [Alluxio caching](https://docs.alluxio.io/os/user/stable/en/core-services/caching.html)

记录 Alluxio 版本、客户端版本、mount 配置、缓存策略和检索日期。升级或重设挂载后，重做冷/热/回退三段验证。