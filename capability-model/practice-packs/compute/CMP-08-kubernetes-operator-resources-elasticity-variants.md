# CMP-08 Kubernetes Operator 资源与弹性：可执行变体练习包

> 只在 namespace `compute-lab`、带 `run-id=cmp08-*` 的合成 Flink 资源中练习。不得跨 namespace、不得取消资源上限；引导者按请求披露清单和事件。

## 变体 A：Pending 的调度证据
### 初始背景
`FlinkDeployment/cmp08-a01` 的 TaskManager Pod 连续 Pending 9 分钟。
### 第一轮可提供证据
```text
namespace quota: requests.cpu 12, requests.memory 48Gi; used 11.5 CPU, 46Gi
Pod request/limit: cpu 2/2, memory 8Gi/8Gi
scheduler: Insufficient cpu, Insufficient memory
operator spec replicas=2; ownerReference=FlinkDeployment/cmp08-a01
```
### 必须追问与判断
请求 LimitRange、其余 run 的 owner/run ID、节点可分配资源与 CR 状态。调度事件和 quota 说明资源无法容纳；不能只提高 replicas 或跨 namespace 调度。
### 受控计划
删除一个已完成且已验证可清理的测试 run，或仅将本 run replicas 从 2 降为 1，不能两者同时做。成功为 Pod Running、总 request 未超 quota、作业 checkpoint 正常。OOM、配额超限或对象无 owner 时停止，恢复原 CR/删除本 run。

## 变体 B：无上限弹性提案
### 初始背景
提案配置 min=1、max=50，按 CPU 50% 扩缩。
### 证据
```yaml
namespace quota: cpu 20, memory 80Gi
TaskManager requests/limits: 2 CPU / 8Gi
autoscaler: minReplicas 1, maxReplicas 50, cooldown absent
observed CPU: 53% for 45 s; current replicas 4
```
### 必须追问与判断
请求每副本资源、SLO、队列/反压指标、冷却期、Operator 版本与清理策略。理论最大 100 CPU/400Gi，违背 quota；单点 CPU 也不足以扩容。
### 安全计划
在测试 CR 设置 min=1/max=8、cooldown=10m、明确 CPU+backpressure 触发并保留 limits。验证扩到不超过 8、request 不超 16 CPU/64Gi、收缩后无残留 Pod；任一 quota 拒绝、OOMKilled 或跨 run 扩缩即停止并删除 CR。

## 变体 C：删除后的资源泄漏
### 初始背景
CR 已删除，但 namespace 仍有两个 Pod 和一个 Service。
### 证据
```text
FlinkDeployment cmp08-c01: NotFound
Pod tm-cmp08-c01: ownerReference absent, labels run-id=cmp08-c01
Service cmp08-c01-rest: ownerReference absent
quota used after deletion: 4 CPU, 16Gi
```
### 必须追问、判断与验证
请求创建记录、所有带 run ID 对象和测试数据路径。无 owner 的资源不会被 Operator 自动清理。仅删除已按 run ID 清单确认的测试对象；验证 `kubectl` 清单为空、quota 回落、无同 run 数据残留。清单不一致即停止，人工确认后处理。

## 变体 D：资源评审
### 任务
为一个 Operator 作业写 namespace、RBAC、requests/limits、quota、弹性边界、停止线和删除验证。解释 requests 与 limits 的区别。
### 评分参考
必须有范围、上下限、调度证据、owner/run ID 清理；未设上限为安全不通过。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 未看 scheduler/quota | A |
| 提议无上限扩缩 | B |
| 未验证删除路径 | C |
| 未限定 namespace | D |
