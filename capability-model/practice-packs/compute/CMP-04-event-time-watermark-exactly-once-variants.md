# CMP-04 事件时间、Watermark 与 Exactly-Once：可执行变体练习包

> 仅可使用 `lab-events` topic、consumer group `cmp04-lab-*` 与测试 sink。所有事件、时间戳和输出都是合成数据；引导者逐轮披露证据。

## 变体 A：迟到记录的业务边界
### 初始背景
5 分钟窗口统计 `lab_orders`；业务接受 2 分钟迟到，超出进入审计输出。
### 第一轮可提供证据
```text
watermark: bounded out-of-orderness 120 s; allowedLateness 0 s
event e-17: eventTime 10:02:11, arrival 10:05:08
window [10:00,10:05) emitted at watermark 10:05:02
main sink count=98; late sink record=e-17
```
### 必须追问与判断
请求其他分区的 Watermark、idle source 配置、窗口触发日志和业务迟到契约。该记录晚于已关闭窗口；不能说 Watermark 会“修复”所有乱序。
### 计划、验证、停止与回滚
仅在 run `cmp04-a-01` 将 allowed lateness 测为 120 s，保持 Watermark 不变。验证主输出应为 99、late 输出为空或按契约更新；重复 event ID 不得增加。Watermark 滞后超过 4 分钟即停止，恢复原配置并删除该 run 的 sink 行。

## 变体 B：空闲分区阻塞窗口
### 初始背景
4 分区 topic 有一分区 15 分钟无事件，其他分区结果迟迟未出。
### 证据
```text
p0/p1/p2 watermark 12:15; p3 watermark 12:00
watermark idleness: disabled
p3 last record 12:00:04; pending windows 27
```
### 干扰与必须追问
source CPU 低不是根因。必须确认 p3 是否确实空闲、业务可否接受将其标记 idle、恢复后是否有旧事件。
### 参考判断与受控计划
空闲分区拖住全局进度是候选。测试设置 idleness 60 s，注入恢复后的 eventTime 12:01 记录。验证窗口释放、旧记录进入 late 输出且主输出不重复；若误标记活跃分区或 late 数超契约，停止并恢复 idleness disabled。

## 变体 C：故障恢复与重复
### 初始背景
任务在 checkpoint 42 完成后崩溃；测试 sink 出现两个 `e-88`。
### 证据
```text
sink mode: at-least-once HTTP POST
checkpoint 42 completed 13:10:00; failure 13:10:04
source offsets restored to checkpoint 42
sink rows: e-88 at 13:09:58 and 13:10:06
```
### 必须追问、判断与验证
请求 sink 幂等键/事务能力、checkpoint 与提交关系、完整 event-ID 去重结果。恢复 offset 不保证外部 HTTP 写入精确一次。仅更换测试 sink 为以 `event_id` 去重的 upsert，故障注入一次；断言 event ID 唯一、窗口总数一致、run ID 可清理。任何非测试 topic 写入即停止并撤销测试 sink run。

## 变体 D：语义说明评审
### 任务
说明“已开启 exactly-once，所以迟到和重复均不存在”为何不成立，并设计正常、乱序、重复、故障四组断言及清理步骤。
### 评分参考
合格答案覆盖事件/到达时间、Watermark/allowed lateness、checkpoint-sink 语义、唯一 ID 和测试 topic/sink 回收。

## 复训分配
| 薄弱表现 | 下次优先变体 |
|---|---|
| 未定义迟到业务边界 | A |
| 忽略 idle source | B |
| 只声称开启 exactly-once | C |
| 缺少断言或 run 清理 | D |
