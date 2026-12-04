# 稳定层可查询证据包

每个 YAML 对应 STB-01 至 STB-04 的一个稳定保障能力模块。所有日志、trace、指标、面板、触发器、告警、路由与配置变更均为虚构、合成、非生产数据；`aliases` 仅表达只读查询意图，不执行查询 DSL、PromQL、API、规则发布、通知或变更。

```yaml
module_id: STB-01
variants:
  A:
    initial:
      environment: 合成非生产环境 / observability-lab-a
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

每个变体必须提供 A/B/C/D、至少三条可查询证据、至少一条拒绝规则和计划门槛。`requires` 中的证据 ID 必须先揭示；计划仅验证字段完整性并返回预定义的合成结果。稳定层计划额外要求 `change`，即由证据支持的单一变量，以及保持不变的服务、标签、查询口径、窗口和负载条件；涉及告警时还必须包含隔离测试接收端与恢复事件。
