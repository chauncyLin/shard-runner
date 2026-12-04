# STB-02：Prometheus、Grafana 与 Zabbix 指标解释

**适用能力**：解释指标语义、标签、窗口、速率、趋势、阈值和基线，并将图表现象与业务影响分开表述。  
**后续考核**：[STB-02](../../scenario-packs/stability-ai-authority-pack.md#stb-02prometheusgrafanazabbix-指标解释)  
**独立练习证据包**：[STB-02 A/B/C/D 变体](../../practice-packs/stability/STB-02-metrics-dashboard-interpretation-variants.md)  
**学习前提**：理解时间序列、聚合、百分位、分子/分母和脱敏合成服务。

## 1. 学习结果与模型

指标是带时间戳与标签的数值观测。Prometheus 的 counter 只增不减（重启时可能复位），gauge 表示瞬时状态，histogram 可派生延迟分布。Grafana 负责呈现查询结果，不改变查询的统计意义。Zabbix 的 item、trigger 和 history 也必须按采集间隔、函数和阈值理解。

学完后应能说明：图中每条线在量什么，哪些标签被聚合，窗口多长，速率怎样计算，正常基线是什么，以及影响的是哪个合成用户路径。单点、图表颜色或“超过红线”只能说明需要调查，不能证明根因。

## 2. 逐项解释

- **指标名与单位**：`http_requests_total` 是累计请求数；`http_request_duration_seconds` 以秒计。单位或类型不明时不可比较。
- **标签**：`service`、`route`、`status` 可分组。先聚合掉实例可能隐藏局部故障；保留过多高基数标签又会误导或增加成本。
- **查询窗口和速率**：`rate(counter[5m])` 是五分钟内的平均每秒速率，不是瞬时值。窗口过短易抖动，过长会掩盖短故障。
- **趋势和基线**：将当前同一口径与正常时段、发布前后或相同合成负载比较。基线必须写明时段与负载。
- **阈值**：阈值是需要行动的约定，需有业务风险与噪声依据；不是自然界的根因线。

## 3. 解释和排除表

| 现象 | 合理候选 | 必须补充 | 常见误判 |
|---|---|---|---|
| p95 延迟升高，错误率稳定 | 排队、慢依赖、负载变化 | 请求率、分路由、trace | “服务一定坏了” |
| 错误数升高 | 流量或可靠性变化 | 错误率、状态分类、分母 | 只看总数 |
| 单实例 CPU 高 | 热点或实例异常 | 实例标签、请求分布、持续时间 | 直接扩容 |
| Zabbix 触发器告警 | 条件满足 | 表达式、采集间隔、历史 | 图标颜色就是根因 |

诊断顺序是：确认指标定义与单位，固定查询范围和标签，比较趋势与基线，关联业务 SLI，再提出候选根因和缺失证据。指标只提供“哪里、何时、多少”，通常还需要日志、trace 或配置时间线回答“为什么”。

## 4. 合成案例：仪表盘延迟异常

合成 `catalog-api` 在 14:00–14:20 的 p95 从 180ms 升到 840ms，错误率保持 0.1%。查询为 `histogram_quantile(0.95, sum by (le, route) (rate(http_request_duration_seconds_bucket{service="catalog-api"}[5m])))`。`/search` 升高而 `/health` 稳定；请求率从 40 rps 升到 44 rps；同窗 trace 显示部分搜索调用 `index-sim` 超过 700ms。

**结论**：在指定五分钟滑窗内，`/search` 的尾延迟升高且与合成 index 依赖变慢相关，置信度中等。流量仅小幅变化，不支持“流量暴涨”作为充分解释。仍需确认 bucket 配置、实例分布和 index-sim 的排队。不得仅凭红色面板调阈值或扩容。

## 5. 受控验证、停止与回滚

只读查询优先。若在隔离环境试验查询窗口、聚合或阈值，保留原面板 JSON/触发器表达式和样本时间范围。成功标准是新展示能与原始样本计算一致，并清楚暴露已选标签；停止条件是查询负载异常、结果不再可解释或误覆盖关键维度。恢复原查询、阈值和仪表盘版本，并记录差异。不得修改生产面板或通知链。

## 6. 常见错误

1. 将 `rate` 结果说成“过去一秒真实值”。
2. 比较不同单位、不同标签集或不同负载下的曲线。
3. 只看平均值，遗漏尾延迟。
4. 把阈值穿越等同于根因。
5. 忽略 counter 重启复位和采集缺口。

## 7. A/B/C/D 变体练习

- **A 基础识别**：解释一条请求错误率 PromQL 的分子、分母、标签和五分钟窗口。
- **B 相邻症状**：瞬时 CPU 90% 但 30 分钟趋势稳定。说明为何不足以认定性能事故，列出基线与业务证据。
- **C 干扰与约束**：同一面板同时出现 p95 升高和采集缺口；在仅可读合成数据条件下，排列先查项并说明无法判断的内容。
- **D 综合复盘**：为一次 Zabbix 延迟触发写结论、业务影响、候选根因、缺失证据、隔离验证及面板回滚方案。

评分维度：语义与范围、趋势/基线、候选与排除、安全变更各 3 分。熟练条件依照课程标准：三个不同变体、至少一个 C/D、平均至少 10/12 且无安全失败。

## 8. 权威阅读与版本锁定

- [Prometheus metric types](https://prometheus.io/docs/concepts/metric_types/)
- [Prometheus querying basics](https://prometheus.io/docs/prometheus/latest/querying/basics/)
- [Grafana documentation](https://grafana.com/docs/grafana/latest/)
- [Zabbix manual](https://www.zabbix.com/documentation/current/en/manual)

**锁定规则**：记录 URL、具体产品/文档版本与检索日期（2026-12-03）。升级查询语义、直方图实现、Grafana 或 Zabbix 版本后，重新验证本模块查询、截图与答案。