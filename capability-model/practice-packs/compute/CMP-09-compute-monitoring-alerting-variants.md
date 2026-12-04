# CMP-09 计算监控与告警闭环：可执行变体练习包

> 指标、规则和 receiver 均为合成 `monitor-lab` 资源。只向限速测试接收端发送告警；生产路由、无界标签与无法移除的规则均为停止条件。

## 变体 A：即时失败告警
### 初始背景
要监控 `lab_etl` 的提交失败，团队提议“error_count > 0”。
### 第一轮可提供证据
```text
job_runs_total{job="lab_etl",outcome="success"}=996 / 15m
job_runs_total{job="lab_etl",outcome="failed"}=4 / 15m
baseline failed rate: 0.05% / 30d; run_id label is present
receiver=monitor-lab-webhook; route label environment=lab
```
### 必须追问与判断
请求提交分母、失败分类、规则窗口、去重键和 resolved 行为。绝对 error_count 缺少规模口径，run_id 是高基数风险。
### 受控计划
以 `sum without(run_id)` 计算 15 分钟失败率，阈值 >1% 且 `for: 5m`，发送一次合成失败。验证 firing、去重与 resolved；若路由不是测试 receiver、标签数量异常增长或规则无法删除即停止并移除规则。

## 变体 B：趋势劣化不是单点尖峰
### 初始背景
P95 时长在 20 分钟内为 220、225、229、232、239 秒；SLO 基线 P95 180 秒，单点阈值为 300 秒。
### 证据约束与判断
成功率 99.9%，队列 P95 18 秒（基线 6 秒），CPU 62%。必须请求同日/同工作负载基线、样本量、部署/输入变更和更长窗口。未越过 300 秒不等于正常；证据支持趋势观察，非即时失败。
### 计划与回退
仅建立测试预警：30 分钟 P95 超基线 25% 持续 15 分钟。验证通知包含窗口、样本、队列与 runbook 链接；恢复到基线后验证 resolved，再删除规则。样本不足或误发生产即停止。

## 变体 C：容量预警与路由
### 初始背景
队列等待 P95 连续 3 天上升，周一高峰接近资源边界。
### 证据
```text
queue_wait_p95: 42s -> 68s -> 101s; capacity utilization P95: 74% -> 82% -> 89%
success rate 99.8%; job duration stable 171-176s
route candidate: capacity-lab; maintenance label=false
```
### 必须追问与判断
请求容量计划、时间窗、维护窗口、标签基数和去重。容量风险不同于作业失败或时长退化。
### 验证
规则为 P95 利用率 >85% 且队列 P95 >90 s 持续 30m，使用 `severity=warning, environment=lab`。只对测试 receiver 注入样本，验证 firing、维护抑制、resolved 和移除。不得用单点 89% 发紧急生产通知。

## 变体 D：闭环评审
### 任务
为即时失败、趋势劣化、容量风险各给一条规则，定义分母/基线/窗口/标签/路由/恢复与删除步骤。
### 评分参考
合格答案不混淆三类信号，避免 run_id 等无界标签，并提供观察窗口与测试 receiver 证据。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 无分母或使用高基数标签 | A |
| 用单点阈值解释趋势 | B |
| 将容量当即时故障 | C |
| 缺少恢复或移除 | D |
