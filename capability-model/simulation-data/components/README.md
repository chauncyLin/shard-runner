# 组件可查询证据包

每个 YAML 文件对应一个组件能力模块，提供 A/B/C/D 四个虚构的非生产状态变体。所有名称、ID、数据和输出均为合成占位符；`aliases` 仅匹配只读查询意图，绝不会连接服务或执行 SQL、命令、CLI、API、变更或通知。

```yaml
module_id: COM-01
variants:
  A:
    initial:
      environment: synthetic-non-production / component-lab-a
      facts: ["虚构事实，例如任务耗时从 20 分钟增加到 65 分钟。"]
      available_operations: ["查看合成只读证据"]
    evidence:
      - id: scope
        aliases: ["确认合成范围"]
        requires: []
        response: "合成范围。"
    rejected_operations:
      - match: "危险或真实操作"
        reason: "中文拒绝原因。"
        suggested_next: "安全只读下一步。"
    plan_gate:
      required_fields: [scope, baseline, change, validation, stop_condition, rollback]
      result: "合成结果。"
```

每个受控实验计划必须限定合成范围、使用同口径基线、只改变一个证据支持变量，并给出验证、停止条件和回滚。