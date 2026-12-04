# 存储可查询证据包

每个 YAML 文件对应一个存储能力模块，并提供 A/B/C/D 四个变体的状态化合成数据。

## 数据约定

```yaml
module_id: STO-01
variants:
  A:
    initial:
      environment: synthetic-non-production / hdfs-lab-a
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

## 面板视图（可选）

变体可增加 `panels`，键为证据 ID；对应证据揭示后，终端与训练客户端才渲染该面板。支持 `table` 与 `text` 两种：

```yaml
    panels:
      blocks:
        kind: table
        title: HDFS 块与副本（合成）
        columns: [块, 期望副本, 健康副本, 状态]
        rows:
          - [blk_801, "3", "2", 待复制]
```

表格单元格必须为字符串，列数与 `columns` 一致；面板只呈现合成状态，不提供查询或操作入口。

所有路径、节点、容量、表、缓存、告警与通知数据均为虚构的非生产数据。HDFS 修复、均衡、扩容、元数据修改、快照清理、缓存驱逐与规则发布只可提交计划，绝不执行。