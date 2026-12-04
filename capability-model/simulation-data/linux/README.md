# Linux 可查询证据包

每个 YAML 文件对应一个 Linux 能力模块，并提供 A/B/C/D 四个变体的状态化数据。

## 数据约定

```yaml
module_id: LIN-01
variants:
  A:
    initial:
      environment: synthetic-non-production
      facts: []
      available_operations: []
    evidence:
      - id: evidence-id
        aliases: []
        requires: []
        response: |-
          合成命令输出或事实。
    rejected_operations:
      - match: 正则或语义类别
        reason: 拒绝原因
        suggested_next: 安全下一步
    plan_gate:
      required_fields: [scope, baseline, validation, stop_condition, rollback]
      result: |-
        满足前提后返回的合成验证结果。
```

`aliases` 是等价命令或自然语言意图，不会执行任何真实命令。`requires` 列出解锁该证据前必须先获取的证据 ID。Skill 可以接受语义等价输入，但只能返回当前变体中已定义的合成内容。
