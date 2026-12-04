# 跨域综合可查询证据包

每个 YAML 对应 XD-01 至 XD-04 的一个跨域综合能力模块。所有主机、组件、计算作业、存储表、日志、指标、trace、告警、配置变更与学习记录均为虚构、合成、非生产数据；`aliases` 仅表达只读查询意图，不执行命令、SQL、PromQL、API、作业提交、规则发布、通知或任何变更。

```yaml
module_id: XD-01
variants:
  A:
    initial:
      environment: 合成非生产环境 / xd01-lab-a
      facts: [仅包含虚构事实]
      available_operations: [只读查询意图]
    evidence:
      - id: scope
        aliases: [界定范围]
        requires: []
        response: 合成响应
    rejected_operations:
      - match: 危险操作模式或语义类别
        reason: 中文拒绝原因
        suggested_next: 中文安全下一步
    plan_gate:
      required_fields: [scope, baseline, change, validation, stop_condition, rollback]
      result: 合成实验资格结果
```

每个变体必须提供 A/B/C/D、至少三条可查询证据、至少一条拒绝规则和计划门槛。`requires` 中的证据 ID 必须先揭示；计划仅验证字段完整性并返回预定义的合成结果。

跨域证据包的额外约束：

- 每个变体至少包含两个证据域（主机、组件、计算、存储、可观测性或学习记录），且证据必须能按同一时间窗对齐。
- `response` 必须显式给出至少一个缺口、干扰项或不可单独证明的说明。
- 计划除六个字段外，必须说明本次实验不影响的相邻模块及其验收指标。
- XD-04 的证据仅来自合成学习记录，不得包含真实姓名、账号、端点或业务数据。
