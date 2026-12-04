# STB-01 ELK 日志关联：可执行变体练习包

> 引导者每次只提供初始背景和学习者请求的当轮证据。全部服务、索引、trace、请求标识和日志均为合成非生产数据；只允许查询 `lab-observability` 的脱敏样本。

## 变体 A：单服务错误链识别
### 初始背景
合成 `checkout-api` 在 10:00–10:15 的 5xx 从 0.2% 升至 3%。样本为脱敏 JSON 日志，不含请求正文。

### 第一轮可提供证据
```text
10:06:12.102 gateway      POST /checkout request_id=r-9 trace.id=t-71 status=202
10:06:12.141 checkout-api calling payment-sim trace.id=t-71
10:06:14.145 payment-sim  timeout waiting for sandbox ledger trace.id=t-71
10:06:14.151 checkout-api dependency timeout -> 502 trace.id=t-71
10:06:14.160 gateway      response 502 trace.id=t-71
```
### 干扰与必须追问
请求总量、状态码分类和错误分母未提供；时间戳是事件时间还是采集时间未注明；只有一条链。必须请求请求量、按状态码的分布、payment-sim 延迟分位、时钟偏差与其他 5xx 的 trace 抽样。

### 参考判断
该链支持“此请求的 502 由 payment-sim 超时传播”，置信度中等。它不证明 ledger 慢的根因，也不代表全部 5xx 相同；单条 `ERROR` 不能作为根因结论。

### 安全受控计划、验证、停止与回滚
默认只读查询。若调整合成环境日志级别，先保存原配置，限定单一服务和 15 分钟窗口；停止条件为日志量异常、发现敏感字段或对测试负载产生可见影响。验证标准是新增字段能串起至少一个合成请求且不改变业务结果；结束后恢复原级别并删除临时索引。

## 变体 B：两个 trace 的伪相关
### 初始背景
同一 5 分钟窗口内，`order-api` 与 `payment-sim` 各出现一批 5xx，值班同学认为“支付故障导致订单失败”。

### 第一轮可提供证据
```text
10:20:03 order-api    500 trace.id=t-88 upstream=payment-sim
10:20:07 order-api    500 trace.id=t-89 upstream=inventory-sim
10:20:11 payment-sim  503 trace.id=t-90 ledger pool exhausted
10:20:15 order-api    200 trace.id=t-88 retry=1
```
### 干扰与必须追问
两条错误链的标识不同；`t-88` 在重试后成功；缺少请求量与两个下游各自的错误率。必须请求按 `trace.id` 抽样、上游状态分类、两个下游的延迟/错误基线和重试后的最终用户结果。

### 参考判断
当前证据只能说明同窗存在两个独立错误候选；`t-88` 的最终结果是重试后 200，不能用首次 500 代表用户影响。不同标识的相邻错误不能串成因果链。

### 受控计划
仅对合成样本按 `trace.id` 抽样 50 条，比较 payment-sim 与 inventory-sim 的错误率与延迟，不修改任何服务或日志级别。停止条件：样本出现非脱敏字段或范围超出 `lab-observability`。

## 变体 C：缺失关联标识与脱敏正文
### 初始背景
`catalog-api` 报 p95 升高；日志正文被脱敏，部分服务缺少 `trace.id`；只允许只读查询。

### 第一轮可提供证据
```text
catalog-api 14:00-14:10: 12 条 WARN cache_miss (no trace.id), 2 条 ERROR upstream_timeout trace.id=t-42
gateway     14:04-14:09: 5xx 0.4%, request rate 42 rps
index-sim   无 trace.id，仅 pod 级延迟聚合
```
### 必须追问
请求分母与状态分类、`t-42` 的完整链、index-sim 的实例级延迟、能否从 gateway `request_id` 反查、时钟偏差。不得为补齐标识而扩大索引范围或收集请求正文。

### 参考判断
证据不足，不能判定 `cache_miss` 与 p95 的因果关系。可确认的是同窗上游 5xx 轻微升高，以及存在一条可追踪的超时链；其余为未知项。

### 计划与停止
仅查询允许字段（`@timestamp`、`service.name`、`log.level`、`trace.id`、`event.duration`），按事件时间排序；字段疑似敏感或时间戳口径不明时立即停止，并向样本所有者申请脱敏补充。不调整日志级别，不跨索引模糊检索。

## 变体 D：两条候选链的复盘
### 任务
给定两条候选链：链 1（gateway → catalog → index-sim 超时），链 2（catalog `cache_miss` → 延迟）。写范围、时间线、已知/未知、支持与反证、置信度、下一步只读采证、合成验证方案和回滚条件，并给出 150 字以内汇报。

### 评分参考
高分答案区分“相关”与“因果”，说明缺少哪些标识或分母，明确何时停止采证；不得合并两条链、不得建议重启或先改配置。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 把单条 `ERROR` 当根因 | B |
| 用采集时间代替事件时间 | A |
| 缺关联标识仍强行定因 | C |
| 未写置信度、未知项或回滚 | D |
