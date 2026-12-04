# 计算层场景权威答案包

适用范围：合成工作负载、测试 topic/table、批准的非生产 namespace。来源以 [Spark](https://spark.apache.org/docs/latest/)、[Flink](https://nightlies.apache.org/flink/flink-docs-stable/)、[Kyuubi](https://kyuubi.readthedocs.io/)、[Celeborn](https://celeborn.apache.org/docs/latest/)、[Alluxio](https://docs.alluxio.io/)、[Flink Kubernetes Operator](https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-main/) 和 [Hive](https://hive.apache.org/docs/) 的对应版本官方文档为准。发布时必须锁定版本与检索日期。

## CMP-01：Spark OOM、倾斜或 Shuffle 失败
必须证据：物理计划、Executor/Driver 内存、GC、分区大小、任务时长、Executor 丢失及 Shuffle 服务记录。可接受答案必须区分 OOM、数据倾斜和 fetch failure；仅在沙盒做单变量实验并保留时长与 Shuffle 基线。禁止只建议“加内存”、直接重启生产作业或不看计划。通过条件：根因假设有两类以上证据，包含验证与恢复原配置。

## CMP-02：AQE 与 Join 优化
必须证据：同一数据集、相同查询、优化前后计划、时长、Shuffle 量与成本。可接受答案：在测试作业逐项比较 AQE、分区或广播 Join，说明广播阈值/数据规模风险。禁止无基线同时改多项或把结果外推到生产。通过条件：有可重复对照、成功阈值和回退配置。

## CMP-03：Flink Checkpoint、状态与反压
必须证据：Checkpoint 时长/对齐、state 大小、busy/idle/backpressured 时间、端到端延迟、sink/source 指标。可接受答案须区分反压、状态增长、对齐慢和外部 sink 慢。禁止直接删除状态或提高所有并行度。通过条件：按证据提出受控改动、验证窗口和状态恢复策略。

## CMP-04：精确一次与 Watermark
必须证据：事件时间、乱序分布、Watermark 策略、checkpoint/sink 语义、重复或迟到记录。可接受答案：在合成 topic 和测试 sink 验证重复、迟到处理与恢复；说明业务可接受迟到边界。禁止在生产 topic 试验或只声称“开启 exactly-once”。通过条件：给出结果一致性断言、清理和回滚。

## CMP-05：Kyuubi 多租户隔离
必须证据：用户/组会话配置、资源限制、队列/引擎行为和受影响租户。可接受答案：采用会话隔离与明确资源上限，保存并恢复原参数。禁止共享无限制会话或以牺牲其他租户解决问题。通过条件：证明隔离、资源限制和恢复均生效。

## CMP-06：Celeborn Shuffle 稳定性
必须证据：分区分布、速率限制、Worker 磁盘容量/压力、失败和重试记录。可接受答案：限定测试作业，针对分区、速率或磁盘中的证据根因调整单一变量。禁止清空 Worker 磁盘或忽略容量保护。通过条件：Shuffle 成功率、延迟和磁盘保护指标均验证。

## CMP-07：Alluxio 计算缓存
必须证据：热数据访问模式、命中率、延迟、UFS 读取、挂载映射。可接受答案：在测试挂载比较前后行为并恢复缓存指令。禁止默认缓存必然提升性能或修改生产映射。通过条件：量化收益与回退后行为。

## CMP-08：Kubernetes Operator 资源与弹性
必须证据：namespace、requests/limits、调度事件、弹性配置、配额和清理对象。可接受答案：测试 namespace 中设置资源上限、调度范围和删除路径。禁止无上限自动扩缩或跨 namespace 操作。通过条件：作业、资源和清理均验证。

## CMP-09：计算监控与告警
必须证据：成功率、时长、资源利用率、队列时间的定义、基线、窗口与路由。可接受答案：区分即时失败、趋势劣化与容量预警，在测试接收端验证触发和恢复。禁止用单点值或生产通知做练习。通过条件：规则、阈值依据、闭环与移除步骤齐全。

## CMP-10：Hive Metastore 元数据不一致
必须证据：声明 schema、表定义、分区元数据、查询表现和变更历史。可接受答案：先做只读比对，提出可逆的测试目录修正并验证读写。禁止 DROP、无备份的元数据修改或把作者归为根因。通过条件：差异、修正、验证和回退均记录。
