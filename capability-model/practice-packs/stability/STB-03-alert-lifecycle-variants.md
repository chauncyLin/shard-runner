# STB-03 告警规则与闭环验证：可执行变体练习包

> 仅在隔离监控栈与测试接收端演练；全部规则、接收端、服务名、负载与演练记录均为合成非生产数据。严禁连接生产通知链路。

## 变体 A：规则三要素
### 初始背景
新规则准备上线：`checkout-api` 5xx 比例大于 2% 且持续 10 分钟。

### 第一轮可提供证据
```text
expr: sum(rate(http_requests_total{service="checkout-api",status=~"5.."}[5m]))
      / sum(rate(http_requests_total{service="checkout-api"}[5m])) > 0.02
for: 10m; min request: 100 / 5m
route: http://alert-receiver.test/alerts (test only); repeat: 10m
baseline: 0.2%; synthetic SLO: 99% success
```
### 干扰与必须追问
未给抑制关系、分组策略、确认人和规则删除计划。必须追问哪些父告警会抑制该规则、分组与去重预期、测试接收端归属、恢复事件如何验收。

### 参考判断
表达式、阈值与 `for` 分别回答“量什么、何时越线、持续多久”。规则形式合理，但未经验证不能宣称闭环完成。

### 安全受控计划
在临时分支写规则并保存原规则/路由；用 12 分钟合成故障负载验证 pending→firing→送达→确认→resolved→删除。停止条件：接收端非隔离、影响非目标服务、通知超限速或无法清除。回滚：删除规则并恢复配置版本。

## 变体 B：短峰值与 for 窗口
### 初始背景
`order-api` 错误率达到 8%，但仅持续 60 秒；规则 `for: 10m`。

### 第一轮可提供证据
```text
14:00-14:01 error ratio 8% (12s buckets), then 0.3%
alert state: pending -> inactive
request rate: 30 rps; min request 100/5m satisfied
```
### 干扰信息
值班认为“已经 8% 了必须 firing”，要求缩短窗口。

### 参考判断
`for: 10m` 未满足，规则不应 firing；这是设计上的抖动过滤。可以评审是否另设短窗口高危规则，但不得绕过 `for` 或为“制造成功”而修改窗口。

### 计划
若评审新规则，固定合成服务与负载，只改变 `for` 或阈值，验证误报率、发现延迟、恢复事件和规则删除；不得改动生产路由。

## 变体 C：抑制设计
### 初始背景
依赖不可达与接口 5xx 同时出现，存在告警风暴风险。

### 第一轮可提供证据
```text
DependencyUnavailable: payment-sim unreachable, firing 14:04
CheckoutHighErrorRate: firing 14:05
suppression: none
receiver: test webhook; repeat interval 10m
```
### 必须追问
依赖关系是否已验证、抑制范围、独立接口故障是否会被隐藏、分组与去重、恢复顺序。不得无证据广泛抑制或指向生产 pager。

### 参考判断
可以设计“依赖不可达抑制下游错误率”的最小抑制，但必须验证：独立接口仍能告警、下游告警在恢复后 resolved、通知数量符合预期。

### 计划与停止
在隔离栈加载抑制规则并保存原配置；用合成负载验证触发、抑制、送达、恢复与去重。若抑制隐藏非目标告警或通知超限速，立即停止并回滚。

## 变体 D：演练审查
### 任务
审查一次演练记录：规则 commit、表达式、12 分钟负载、pending/firing 时间、接收 payload、确认人、resolved 事件、规则删除记录。指出缺失环节、残余风险和可执行回滚。

### 评分参考
高分答案覆盖规则语义、证据闭环、安全隔离与回滚完整；能指出“只验证触发未验证恢复”“未删除测试规则”“接收端非隔离”等缺口。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 忽略 `for` 与请求量下限 | B |
| 只验证触发不验证恢复 | D |
| 未验证抑制/路由 | C |
| 未说明隔离与回滚 | A |
