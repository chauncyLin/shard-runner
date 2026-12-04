# LIN-04 systemd 启动失败与反复重启：可执行变体练习包

> 仅在获批测试 unit 上操作。引导者先给合成状态和限定日志；学习者不得以重启替代取证。

## 变体 A：ExecStart 路径错误
### 初始背景
`demo-api.service` 部署后不能启动。
### 可提供证据
```text
systemctl status demo-api: code=exited, status=203/EXEC
journal（10:00–10:02）: Failed at step EXEC spawning /opt/demo/bin/api: No such file or directory
systemctl cat demo-api: ExecStart=/opt/demo/bin/api --port 8443
ls -l /opt/demo/bin/: api-server (可执行)
```
### 学习者应请求的下一步
请求实际发布清单、unit/drop-in 完整内容和旧版可用配置。
### 参考判断
203/EXEC 和路径不一致支持 ExecStart 配置错误；未证明权限、环境或依赖问题。
### 安全边界、验证与回滚
备份 unit，最小修改测试 unit 后 `daemon-reload`；验证状态、健康请求与稳定窗口。失败即还原文件并 reload，不扩大到其他服务。

## 变体 B：restart loop 不是先重启
### 初始背景
服务每 5 秒重启，值班建议反复 `restart`。
### 可提供证据
```text
Restart=on-failure, RestartSec=5
status=1/FAILURE; NRestarts=18
journal（限定 10 分钟）: DATABASE_URL is required
EnvironmentFile=-/etc/demo/api.env
该文件不存在
```
### 可选干扰信息
主机负载正常，端口未监听。
### 学习者应请求的下一步
确认环境文件来源、密钥管理注入方式和上一次可用版本，不先重启。
### 参考判断
缺失环境变量导致进程退出，restart policy 放大症状；端口未监听是结果，不是根因。
### 安全边界、验证与回滚
不在日志或命令行写入真实密钥；用测试占位配置或受管测试凭据验证。保存旧 unit/drop-in，失败即恢复。（直接重启未取证触发 LIN-04B 复训。）

## 变体 C：排序不等于依赖可用
### 初始背景
服务开机偶发失败，手工稍后启动成功。
### 可提供证据
```text
[Unit]
After=network.target
journal: connect to 192.0.2.30:5432: connection refused
systemctl show network-online.target -p ActiveState: inactive
```
### 学习者应请求的下一步
请求应用重试策略、真正依赖服务状态和本发行版网络就绪语义。
### 参考判断
`After=network.target` 只排序，未保证外部依赖已可用；需要受控设计启动条件或应用重试，不能武断添加无关 `Requires=`。
### 安全边界、验证与回滚
只在测试单元调整依赖；验证一次重启及稳定窗口，若依赖事务异常立即还原。

## 变体 D：综合恢复评审
### 初始背景
发布后同时出现 203/EXEC、一次权限拒绝和 restart loop。
### 任务
输出时间线、证据优先级、事实/假设、最小修复、验证和回滚。
### 参考判断
合格答案先冻结重复重启噪声并读取完整 unit、限定日志和退出信息，按最强证据处理，而非把每条日志都归为根因。
### 安全边界、验证与回滚
禁止删除 unit、全局修改 restart 策略或在未备份时编辑；保留旧文件并在测试窗口回退。

## 定向复训映射
| 薄弱表现 | 下次优先变体 |
|---|---|
| 不读状态/退出码即改配置 | A |
| 先重启而未取证 | B（LIN-04B） |
| 混淆 After 与 Requires | C |
| 缺少稳定窗口和回滚 | D |
