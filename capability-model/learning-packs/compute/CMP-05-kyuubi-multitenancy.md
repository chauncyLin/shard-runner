# CMP-05：Kyuubi 多租户会话隔离与资源边界

**适用能力**：以用户/组会话配置、资源上限、队列/引擎行为证明多租户隔离。  
**后续考核**：[CMP-05](../../scenario-packs/compute-authority-pack.md#cmp-05kyuubi-多租户隔离)  
**独立练习证据包**：[CMP-05 A/B/C/D 变体](../../practice-packs/compute/CMP-05-kyuubi-multitenancy-variants.md)  
**前提**：获批测试用户、测试队列和非生产引擎。

---

## 1. 系统模型与目标

Kyuubi 接收 JDBC/SQL 客户端连接，将用户或组映射到 server/session、engine 和底层计算资源。隔离不是“用户不同”即可成立，还需要会话可见范围、认证/授权、资源队列和每租户 requests/limits 或调度份额共同工作。一个租户的长查询不应绕过边界占尽其他租户的资源。

目标是建立可复现的两租户测试，证明会话隔离、明确资源限制和原参数恢复都生效。

## 2. 证据解释与推理

| 证据 | 回答的问题 | 不能单独证明 |
|---|---|---|
| user/group 映射与 session 配置 | 谁获得哪类会话或 engine | 实际资源有上限 |
| engine/queue 行为 | 请求被路由到哪里 | 其他租户不会受影响 |
| requests/limits、quota、调度快照 | 资源边界是否明确 | SQL 结果隔离 |
| session 列表、可见对象与审计 | 是否跨租户共享会话/对象 | 长任务公平性 |
| 测试负载下两方时延/拒绝记录 | 隔离是否在竞争中成立 | 生产规模的容量结论 |

先记录受影响租户、原映射、原队列和资源快照。若 A 的资源上升且 B 的时延也升高，需要查看是否共用引擎/队列、是否缺少上限，不能靠限制 B 来“修复”。隔离需同时验证身份路由和资源行为。

## 3. 安全、变更、验证与回滚

禁止无限制共享会话，禁止通过损害其他租户来缓解争抢。只创建测试用户/组与测试队列，设置明确 CPU、内存、并发或配额上限。保存原配置、权限与映射；不跨 namespace/队列操作。

成功标准：A 的受限负载被限制或排队；B 在其获批边界内完成基准查询；两者不共享 session；恢复后所有测试对象消失、原参数一致。停止条件：权限越界、任何无限制 engine、B 的基线恶化超过阈值或无法恢复。回滚删除测试映射与 engine，恢复保存的原参数。

## 4. 完整合成案例

租户 `analyst-a` 与 `etl-b` 共用默认 engine。A 提交 12 个长查询后，B 的小查询 P95 从 8 秒升到 94 秒。会话快照显示同一 engine，队列无每组限制，A 可使用 24 vCPU。

在测试范围中，将 A、B 路由到各自测试 engine/队列，A 上限设为 4 vCPU、8 GiB、2 并发，B 保持其批准的 2 vCPU、4 GiB、1 并发。A 的第 3 个查询排队；B 的 P95 回到 10 秒，session audit 未出现交叉复用。保存结果后删除测试 engine 和映射，复核原始默认配置未被改动。

推理：结果支持该测试策略的隔离，不支持“给 A 更多资源”或影响生产用户。报告需包含原配置、限制、两租户证据、恢复记录和容量未知项。

## 5. 常见错误

1. 仅按用户名分类，不验证 engine/queue 和资源限制。
2. 让一个共享会话无限制运行。
3. 为 A 预留全部资源，导致 B 被挤出。
4. 未保存原参数就改默认 engine。

## 6. 渐进练习与变体

- **A**：列出证明隔离至少需要的身份、会话和资源证据。
- **B**：用户不同但两者共享一个无限制 engine。解释为何这不是隔离。
- **C**：两个组必须共用测试集群且配额有限。设计公平上限、测试负载、停止和恢复。
- **D**：审阅一份“提升争抢用户优先级”方案，指出受害租户风险并改为可验证方案。

## 7. 官方资料与版本锁定

- [Apache Kyuubi documentation](https://kyuubi.readthedocs.io/)
- [Kyuubi configuration](https://kyuubi.readthedocs.io/en/master/configuration/settings.html)
- [Kyuubi authentication and authorization](https://kyuubi.readthedocs.io/en/master/security/index.html)

发布时锁定 Kyuubi、资源管理器/调度器版本、配置键与检索日期。身份映射、默认 engine 或调度器升级后，重测隔离和恢复。