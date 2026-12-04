# 计算层可查询证据包

每个 YAML 对应 CMP-01 至 CMP-10 的一个计算层能力模块。所有内容均为虚构、合成、非生产数据；`aliases` 仅表达只读查询意图，不执行命令、SQL、API 或变更。

```yaml
module_id: CMP-01
variants:
  A:
    initial:
      environment: 合成非生产环境 / compute-lab-a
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

每个变体必须提供 A/B/C/D、至少三条可查询证据、至少一条拒绝规则和计划门槛。`requires` 中的证据 ID 必须先揭示；计划仅验证字段完整性并返回预定义的合成结果。计算层计划额外要求 `change`，即由证据支持的单一变量，以及保持不变的条件。

变体可增加 `panels`，键为证据 ID，仅在对应证据揭示后渲染；支持 `table`（列与行为字符串数组）和 `text`（逐行文本），用于模拟 Spark UI 的 Stage、Task、Executor 或 SQL 计划视图：

```yaml
    panels:
      tasks:
        kind: table
        title: 分区与 Task（合成）
        columns: [分区, 输入大小, Task P95]
        rows:
          - [partition-17, 9.2 GB, 780 s]
```

面板只呈现合成状态，不提供查询或操作入口，也不替代计划门槛验证。
