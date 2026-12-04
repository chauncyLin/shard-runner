# AI 工程可查询证据包

每个 YAML 对应 AIC-01 至 AIC-03 的一个 AI 辅助工程能力模块。所有仓库、分支、diff、需求、AI 建议、测试记录、文档、依赖与风险登记均为虚构、合成、隔离环境数据；`aliases` 仅表达只读查询意图，不执行 Git、构建、测试、安装、网络、代码生成、提交或部署。

```yaml
module_id: AIC-01
variants:
  A:
    initial:
      environment: 合成隔离环境 / isolated-repo-a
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

每个变体必须提供 A/B/C/D、至少三条可查询证据、至少一条拒绝规则和计划门槛。`requires` 中的证据 ID 必须先揭示；计划仅验证字段完整性并返回预定义的合成结果。AI 工程模块的计划额外要求：`change` 限于一个受证据支持的最小改动；`validation` 必须区分测试意图与实际执行状态；`rollback` 必须指向基线提交或已知良好版本。AI 建议始终是候选输入，不能作为需求确认、测试结果或安全批准。
