# CMP-08：Kubernetes Operator 资源边界与弹性

**适用能力**：在测试 namespace 中用 requests/limits、调度事件、弹性配置、quota 与清理对象验证作业。  
**后续考核**：[CMP-08](../../scenario-packs/compute-authority-pack.md#cmp-08kubernetes-operator-资源与弹性)  
**独立练习证据包**：[CMP-08 A/B/C/D 变体](../../practice-packs/compute/CMP-08-kubernetes-operator-resources-elasticity-variants.md)  
**前提**：获批测试 namespace，禁止跨 namespace。

---

## 1. 系统模型与目标

Flink Kubernetes Operator 通过自定义资源声明期望作业状态，并创建/协调 Pod 等 Kubernetes 对象。`requests` 影响调度预留，`limits` 约束可用资源；namespace 的 ResourceQuota/LimitRange 施加边界。弹性与 autoscaling 只能在最小/最大副本、资源上限、指标和冷却条件均明确时讨论。删除路径包括自定义资源、相关 Job/Pod 与测试数据清理。

目标是在隔离 namespace 中证明作业运行、资源未越界、调度符合预期且清理完整。

## 2. 证据解释与推理

| 证据 | 用途 | 不能单独证明 |
|---|---|---|
| namespace、RBAC、quota | 操作范围和总边界 | 单 Pod 有 limits |
| Pod requests/limits、实际 usage | 预留/上限及是否受压 | 弹性策略安全 |
| scheduler events、Pending 原因 | 为什么未调度或被驱逐 | 应立即扩大集群 |
| autoscaling min/max、触发指标 | 扩缩范围与条件 | 指标导致的业务收益 |
| owner references、删除记录 | 清理是否完整 | 数据语义正确 |

若 Pod Pending，先读事件：可能是 quota、节点资源、taint/affinity 或 request 过大。不能看到 Pending 就删除其他 workload。若弹性导致资源争抢，检查最大副本与每副本 request 的乘积是否超过 namespace quota，再设计限定测试。

## 3. 安全、验证、停止与回滚

禁止无上限 autoscaling、跨 namespace 操作或没有删除路径的试验。所有对象添加 run ID；使用最小权限 service account。预先保存原 YAML/配置和列出创建对象。

成功标准：作业达到预期状态；Pod 实际使用未突破 limits；调度事件无未处理拒绝；在负载变化下副本仅在 min/max 内变化；删除后无 run ID 的 CR、Job、Pod、ConfigMap 或测试 PVC。停止条件：quota 接近耗尽、对象出现在非目标 namespace、OOM/驱逐增加或清理失败。回滚删除 run ID 对象并恢复原 manifest/弹性配置。

## 4. 完整合成案例

测试 namespace quota 为 12 CPU、24 GiB。提案将 Job 扩至 10 个 TaskManager，每个 request 2 CPU/4 GiB，且无 max replicas。事件显示 6 个 Pod Pending：`exceeded quota`。这不是调度器故障。

修正为 min 2、max 4，每个 1 CPU/2 GiB，保留 JobManager 1 CPU/2 GiB；最大申请为 5 CPU/10 GiB。合成负载下扩至 4，再降回 2，处理延迟在目标内，Pod 无 OOM。删除 CR 后确认相关 Pod、Service、ConfigMap 与测试 PVC 均消失。若任何资源泄漏或跨 namespace 创建，停止并执行清理清单。

## 5. 常见错误

- 把 `requests` 当成强制上限，忽略 `limits`。
- Pending 后扩大或清空其他 namespace 的资源。
- 只验证作业成功，不验证 quota、事件和清理。
- 使用无限最大副本来解决延迟。

## 6. 渐进练习与变体

- **A**：说明 namespace、request、limit、quota 各约束什么。
- **B**：Pod Pending 但节点看似空闲。列出应先读取的调度证据。
- **C**：负载突增且 quota 固定。设计有 max replicas 的弹性和停止线。
- **D**：审阅一个 Operator manifest，补齐范围、资源上限、验证和删除路径。

## 7. 官方资料与版本锁定

- [Flink Kubernetes Operator documentation](https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-main/)
- [Kubernetes resource management](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/)
- [Kubernetes ResourceQuota](https://kubernetes.io/docs/concepts/policy/resource-quotas/)

锁定 Operator、Flink、Kubernetes API 版本、CRD 版本和检索日期。升级后复核字段、默认清理行为和 autoscaler 语义。