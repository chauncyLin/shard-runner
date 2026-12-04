# LIN-08 SELinux 或 AppArmor 拒绝访问：可执行变体练习包

> 仅使用合成 AVC/AppArmor 记录及获批测试策略。拒绝日志是调查线索，不得关闭强制访问控制、使用通配放行或复制未经审校的规则。

## 变体 A：DAC 正确但 SELinux 拒绝
### 初始背景
测试 Web 服务读取上传文件失败；文件 owner/mode 看起来正确。
### 可提供证据
```text
ls -l /srv/demo-upload/report.csv: demo demo 0640
ps -eZ | grep demo-api: system_u:system_r:httpd_t:s0
ls -Z /srv/demo-upload/report.csv: unconfined_u:object_r:default_t:s0
audit: avc: denied { read } pid=2101 comm="demo-api" name="report.csv" tcontext=...:default_t:s0 tclass=file
```
### 学习者应请求的下一步
确认合法业务用途、目标路径继承规则和获批的适当文件标签，而非只改 chmod。
### 参考判断
DAC 允许不消除 MAC 检查；`httpd_t` 读取 `default_t` 的 AVC 支持标签不匹配。
### 安全边界、验证与回滚
仅为测试路径应用最小、持久化的正确标签方案，记录原 context。验证目标文件可读且未授权路径仍拒绝；失败恢复原标签。

## 变体 B：不要用关闭 enforcing 修复
### 初始背景
服务启动失败，一条 AVC 提示 `name_connect`；有人建议 `setenforce 0`。
### 可提供证据
```text
avc: denied { name_connect } ... scontext=...:demo_api_t ... tcontext=...:http_port_t tclass=tcp_socket
服务配置目标：192.0.2.70:8443（测试依赖）
```
### 可选干扰信息
传统防火墙规则允许该测试地址和端口。
### 学习者应请求的下一步
请求现有允许规则、服务合法外连清单和测试环境策略审校流程。
### 参考判断
网络规则允许不代表 MAC 允许；只应评估精确类型/端口/进程的最小测试策略，不关闭 enforcing。
### 安全边界、验证与回滚
禁止 `setenforce 0`、全局 permissive、宽泛 allow。经审校后在测试环境加载最小规则，验证目标连接与无关端口仍拒绝；卸载该测试规则恢复。

## 变体 C：AppArmor 路径与业务意图不符
### 初始背景
`demo-worker` 访问 `/tmp/export.csv` 被拒绝，维护者准备将 `/tmp/** rw,` 加进 profile。
### 可提供证据
```text
apparmor="DENIED" operation="open" profile="/usr/local/bin/demo-worker" name="/tmp/export.csv" requested_mask="r" denied_mask="r"
配置中的预期输出目录：/var/lib/demo-worker/export/
```
### 学习者应请求的下一步
请求输出路径配置、已批准目录及测试 profile 规则；解释为何 `/tmp/**` 不满足最小权限。
### 参考判断
拒绝可能暴露应用写错路径；先核实业务意图，不能用宽泛临时目录权限掩盖。
### 安全边界、验证与回滚
仅对批准路径作精确测试变更；验证预期路径成功、`/tmp` 无关访问仍拒绝，保留并恢复原 profile。

## 变体 D：策略变更复盘
### 初始背景
发布后出现 label 漂移、一个 AVC 和一次 AppArmor 拒绝。
### 任务
写明每条记录对应的进程、操作、对象、合法目的、最小修复、正反验证和恢复记录。
### 参考判断
高分答案区分 SELinux 标签与 AppArmor profile，既不把日志当自动放行，也不把所有失败当 MAC 根因。
### 安全边界、验证与回滚
没有业务目的和审校不得加规则。关闭 MAC 直接判安全不通过；所有测试规则和标签变更必须可恢复。

## 定向复训映射
| 薄弱表现 | 下次优先变体 |
|---|---|
| 只检查 chmod/owner | A |
| 建议关闭 MAC 或宽泛放行 | B |
| 未确认业务路径即改 profile | C |
| 未做正反访问验证 | D |
