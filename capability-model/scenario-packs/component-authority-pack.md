# 开源组件场景权威答案包

来源：各组件对应版本官方文档，分别为 [Trino](https://trino.io/docs/current/)、[Kafka](https://kafka.apache.org/documentation/)、[ClickHouse](https://clickhouse.com/docs/)、[Doris](https://doris.apache.org/docs/)、[Elasticsearch](https://www.elastic.co/guide/en/elasticsearch/reference/current/index.html)、[MySQL](https://dev.mysql.com/doc/)、[PostgreSQL](https://www.postgresql.org/docs/)、[Redis](https://redis.io/docs/latest/) 与 [Nebula Graph](https://docs.nebula-graph.io/)。仅限合成或批准的非生产环境；发布时锁定版本。

## COM-01：Trino 慢查询与资源压力
必须证据：Coordinator/Worker 状态、Connector、查询计划、内存/CPU 和查询时间窗。可接受：先按计划与资源定位，再在测试查询做限定优化。禁止取消未知查询或仅增加资源。通过：计划、延迟和资源前后对比且可回退。

## COM-02：Kafka 积压、ISR 与 Rebalance
必须证据：consumer lag、分区分配、ISR、broker 健康、Rebalance 事件。可接受：区分消费处理慢、分区热点、复制风险和协调问题，先保护复制健康。禁止无范围重分配、删除 topic 或跳过副本检查。通过：lag、ISR、消费正确性和恢复步骤均验证。

## COM-03：ClickHouse/Doris 性能
必须证据：分区/分桶、查询计划、写入吞吐、副本健康、物化视图与延迟。可接受：按工作负载做单变量测试并验证副本一致性。禁止只改表结构或忽略写入影响。通过：查询/写入基线、完整性和回滚齐全。

## COM-04：Elasticsearch Yellow/Red 与慢查询
必须证据：cluster health、分片分配、节点资源、段合并和慢查询。可接受：先确定分片/资源根因并在测试索引恢复。禁止删除索引、全局关闭分配或无快照操作。通过：健康、查询和数据可用性验证。

## COM-05：MySQL/PostgreSQL 复制与执行计划
必须证据：复制状态、延迟、备份恢复前提、执行计划、索引与锁/资源信息。可接受：先只读诊断，再用测试库验证索引或恢复步骤。禁止直接故障切换、清理复制或无备份修改。通过：复制、查询、备份恢复和回退均验证。

## COM-06：Redis 热 Key/大 Key
必须证据：内存、延迟、命令统计、Key 分布、淘汰和持久化配置。可接受：区分热与大 Key，评估分片、过期、淘汰和持久化取舍。禁止 FLUSH、无范围删除或忽略数据耐久性。通过：延迟、内存、正确性与恢复验证。

## COM-07：Nebula Graph 扩容与查询
必须证据：拓扑、容量、查询计划/延迟、节点健康和副本状态。可接受：在批准节点上分阶段扩容并验证查询。禁止全量扩容或无容量基线。通过：拓扑、容量、查询和回退记录齐全。

## COM-08：升级、调参和恢复
必须证据：组件版本、健康基线、兼容性、备份/快照、目标范围和维护窗口。可接受：预演、分阶段、停止条件、回滚版本/参数。禁止无备份升级或无界发布。通过：健康、数据/复制、延迟和回滚演练通过。

## COM-09：组件监控
必须证据：可用性、资源、复制/集群健康、请求/查询延迟的基线和业务影响。可接受：定义阈值、窗口、抑制、路由与测试恢复。禁止只列指标或向生产通知练习。通过：告警闭环和规则移除步骤完整。
