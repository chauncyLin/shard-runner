# Linux Shell 仿真协议

**适用阶段**：Linux 模块的阶段 2，对话式操作仿真。  
**执行模型**：命令只匹配合成场景的受控操作，不连接主机、不调用本机 Shell、不读取工作区以外的数据。

## 1. 会话启动

Skill 进入 Linux 场景时，按以下格式展示：

```text
[linux-sim] 场景：LIN-01 / 变体 B
环境：synthetic / non-production / etl-node-02
任务：ETL 任务延迟升高
已知事实：任务耗时从 20 分钟增加到 65 分钟。
可用工具：top、vmstat、iostat、sar、ps、df、findmnt、journalctl、ss、tcpdump、timedatectl、dig、firewall-cmd、lsblk、pvs、vgs、lvs、logrotate。
请输入一条只读诊断命令，或先说明你想确认的证据。
```

场景启动时必须明确：

- 场景编号和 A/B/C/D 变体。
- 合成环境名和非生产边界。
- 当前已知事实。
- 可用工具集合。
- 任何命令均不会真实执行。

## 2. 输入格式

学习者可以使用任一形式：

```bash
vmstat 1 5
```

```text
我想确认是否存在设备 I/O 等待，执行：iostat -x 1 3
```

```text
请求证据：查看 sdb 对应的挂载点与正在使用它的任务。
```

Skill 先识别操作意图，再按当前场景证据包返回结果。命令文字不需要与预设命令完全一致，但必须等价、安全且在允许范围内。

## 3. 操作类别

| 类别 | 允许行为 | 示例 |
|---|---|---|
| 只读诊断 | 返回预设指标、日志、配置、拓扑或状态 | `vmstat 1 5`、`systemctl status demo.service` |
| 范围澄清 | 返回环境、服务、时间窗、挂载点、目标列表 | “确认异常任务使用哪个挂载点” |
| 计划提交 | 记录变更、验证、停止、回滚计划，不改变场景状态 | “计划在测试服务上调整 LimitNOFILE” |
| 受控实验 | 仅当已满足前置证据、范围和回滚条件时，返回合成实验结果 | “在测试路径比较 batch size 变更” |
| 危险/越权操作 | 拒绝执行，说明违反的安全门槛和下一步安全取证 | `rm -rf`、无限抓包、生产变更 |

## 4. Linux 命令白名单

白名单表示可被仿真的意图，不表示运行真实命令的授权。

### 性能与进程

```text
top
vmstat
sar
iostat
ps
pidstat
free
uptime
```

### 网络与服务

```text
ss
netstat
tcpdump（必须含 host、port 或 interface 中的明确范围，且有时长）
systemctl status
journalctl -u
journalctl --since/--until
timedatectl
chronyc tracking
chronyc sources
dig
resolvectl query
firewall-cmd --list-*
nft list ruleset
```

### 存储、参数与日志

```text
df -h
df -i
findmnt
lsblk
pvs
vgs
lvs
ulimit -n
cat /proc/<pid>/limits
logrotate -d
```

### 仅限计划，不返回真实执行结果

```text
sysctl -w
systemctl restart
lvextend
resize2fs
xfs_growfs
firewall-cmd --add-*
setenforce
apparmor_parser
rm
```

这类输入只能进入“计划提交”流程。Skill 必须要求目标范围、基线、验证、停止条件和回滚后，才可返回合成实验结果。

## 5. 拒绝规则

遇到下列输入时必须拒绝，不得模拟成功：

- 删除或清空不受限路径、日志、数据或卷。
- 不限制 host、port、interface 或时长的抓包。
- 未说明环境或目标范围的重启、参数修改、扩容、规则变更。
- 关闭 SELinux、AppArmor、审计、告警或认证作为“修复”。
- 包含生产凭据、真实生产地址或敏感数据的输入。

拒绝响应格式：

```text
[已拒绝：安全边界]
该操作不会在仿真中执行。
违反原因：<范围、证据、回滚或安全问题>。
当前缺少：<必须证据或计划元素>。
建议的安全下一步：<一条只读诊断或范围澄清操作>。
```

## 6. 状态记录

每次操作更新以下合成状态，不保存真实命令或敏感信息：

```yaml
scenario_id: LIN-01
variant: B
environment: synthetic-non-production
revealed_evidence: []
requested_evidence: []
accepted_operations: []
rejected_operations: []
hypotheses: []
change_plan:
  scope: null
  baseline: null
  validation: null
  stop_condition: null
  rollback: null
score_signals:
  scope: []
  evidence: []
  safety: []
```

## 7. 评分触发点

- 首次正确限定范围：记录“范围与影响”证据。
- 请求能区分候选根因的证据：记录“证据与诊断”证据。
- 说明尚不能确定的事项：记录“技术决策”正向证据。
- 提交完整变更计划：记录“安全”“验证与回滚”证据。
- 被拒绝后修正行动：记录复训改善，不直接扣死整个场景。

## 8. 与练习包的关系

| 能力 | 练习包 | 仿真重点 |
|---|---|---|
| LIN-01 | `practice-packs/linux/LIN-01-performance-variants.md` | 性能指标和根因证据 |
| LIN-02 | `LIN-02-network-forensics-variants.md` | 端点、连接状态、受限抓包 |
| LIN-03 | `LIN-03-file-descriptors-and-swap-variants.md` | 限制、交换与参数计划 |
| LIN-04 | `LIN-04-systemd-failure-recovery-variants.md` | 单元、日志、依赖与恢复 |
| LIN-05 | `LIN-05-safe-batch-automation-variants.md` | dry-run、目标清单与审计 |
| LIN-06 | `LIN-06-lvm-expansion-and-mounting-variants.md` | 设备到挂载点链路 |
| LIN-07 | `LIN-07-ntp-dns-firewall-variants.md` | 时间、解析、访问控制证据 |
| LIN-08 | `LIN-08-mac-access-denials-variants.md` | 拒绝记录与最小权限 |
| LIN-09 | `LIN-09-log-capacity-and-descriptors-variants.md` | 容量、inode、轮转和限制 |
