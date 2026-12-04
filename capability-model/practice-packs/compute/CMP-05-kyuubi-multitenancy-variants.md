# CMP-05 Kyuubi 多租户隔离：可执行变体练习包

> 使用合成租户 `team_amber`、`team_cobalt`、测试队列和非生产 Kyuubi engine。引导者按请求出示证据；不得共享无限制会话，也不得以牺牲另一租户解决问题。

## 变体 A：身份与会话边界
### 初始背景
两租户分别执行 `SELECT current_user()`，值班称“看到不同用户，因此已经隔离”。
### 第一轮可提供证据
```text
amber session s-101 -> engine e-shared, queue lab-default
cobalt session s-102 -> engine e-shared, queue lab-default
user/group mapping: both -> sparkUser=kyuubi
engine config: maxSessions=50; per-user limit absent
```
### 必须追问与判断
请求认证委派、session 可见性、表权限、实际资源归属和 engine 日志。用户显示不同不足以证明资源或会话隔离；共享无限制 engine 是风险。
### 受控计划
在测试环境创建按组路由的 engine 与每组 `maxSessions=3`，保留原参数。分别提交只读合成 SQL，验证不可见会话、正确队列及无越权读取。任何跨组可见或超过配额仍执行即停止，删除测试 engine/映射并恢复原配置。

## 变体 B：公平边界而非挤压
### 初始背景
amber 的长查询使 cobalt P95 排队从 8 s 到 210 s。
### 证据
```text
queue lab-default: 12 vCPU / 48 GiB used by amber, cobalt allocated 0
amber sessions=8; cobalt sessions=2
engine e-shared has no CPU/memory quota; cobalt query itself CPU 0.4 vCPU
```
### 干扰与必须追问
amber SQL 慢不是调整 cobalt 优先级的充分理由。必须请求两组 SLO、队列调度配置、requests/limits 与拒绝记录。
### 判断与计划
这是缺少资源边界的候选。仅测试为每组设 6 vCPU/24 GiB 上限与 2 session 配额，保持总预算不变。成功为 cobalt P95 小于 30 s 且 amber 被限额/排队而非被无提示中断；任一组超过总配额或错误率超 1% 即回滚。

## 变体 C：拒绝是否为正确隔离
### 初始背景
配置后 amber 第四会话被拒绝，报告称系统故障。
### 证据
```text
Kyuubi: session limit reached group=amber limit=3
cobalt: 2 sessions, query P95 19 s
resource use: amber 5.7/6 vCPU, 22/24 GiB; cobalt 3.0/6 vCPU
```
### 必须追问与参考判断
请求用户可理解的拒绝信息、配额契约和审计记录。若限制符合批准策略，拒绝是预期保护而非故障；不能秘密提高上限。
### 验证与回滚
以批准的 amber 第四连接复测拒绝、cobalt 独立完成、审计含 session ID。测试结束后关闭所有测试 session/engine，删除测试队列映射，复核无残留。

## 变体 D：隔离评审
### 任务
给出两租户的身份、会话、资源、队列、审计、成功标准、停止线和恢复清单。说明为何“共享 engine 但不限制资源”不通过。
### 评分参考
高分方案同时证明隔离、资源上限和恢复，不将另一租户降级当作成功。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 仅凭用户名判断隔离 | A |
| 用牺牲另一租户解决问题 | B |
| 将预期配额拒绝当故障 | C |
| 缺少 engine/映射清理 | D |
