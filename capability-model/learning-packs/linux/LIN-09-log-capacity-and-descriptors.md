# LIN-09：日志满盘与文件句柄耗尽

**适用能力**：同时诊断字节容量、inode、日志增长/轮转和服务描述符限制，以保留证据的方式恢复服务。  
**后续考核**：[LIN-09](../../scenario-packs/linux-authority-pack.md#lin-09日志满盘与文件句柄耗尽)  
**独立练习证据包**：[LIN-09 A/B/C/D 变体](../../practice-packs/linux/LIN-09-log-capacity-and-descriptors-variants.md)  
**学习前提**：理解文件系统、inode、日志轮转、进程限制与服务重开日志；仅清理批准的测试范围。

---

## 1. 学完后应能做到什么

1. 区分块容量满、inode 耗尽、已删除但仍被进程持有的文件和持续日志增长。
2. 解读 `df`/`df -i`、目录来源、logrotate 配置与 dry-run、服务限制和当前描述符数。
3. 修复轮转频率、保留、压缩、权限或 postrotate 的最小问题，并验证服务重开日志。
4. 以观察窗口确认容量和描述符恢复，并保留回退配置。

## 2. 系统模型、术语与前置知识

文件系统可因字节空间或 inode 耗尽而拒绝新文件。`df -h` 衡量块使用，`df -i` 衡量 inode 使用；两者必须一起看。删除目录项不一定立即释放空间：若进程仍持有打开的文件描述符，空间要到该 fd 关闭才回收。

logrotate 根据配置选择周期、大小、保留数、压缩、权限和 `postrotate`。轮转文件后，仍写旧 fd 的服务可能需要安全的 reopen/signal 或服务专用机制。描述符耗尽还受服务级 `LimitNOFILE`、PID 实际限制和打开数影响。只扩容或只删日志都会掩盖增长来源、轮转失败或句柄问题。

## 3. 命令、配置与证据解释

| 证据 | 回答什么问题 | 不能单独证明什么 |
|---|---|---|
| `df -hT /var/log`、`df -i /var/log` | 字节/inode 使用和文件系统类型 | 哪些目录或进程负责增长 |
| `du -xhd1 /var/log`（获批范围） | 顶层目录的可见容量来源 | 已删除仍打开文件 |
| `lsof +L1`（获批时） | 被删除但仍打开的文件 | 轮转配置应如何改 |
| `logrotate -d /etc/logrotate.conf` | 配置解析和预演动作，不执行轮转 | 实际轮转后服务一定重开 |
| `logrotate -v ...` 的受控测试输出 | 测试轮转过程 | 无关日志/服务健康 |
| `/proc/PID/limits`、`/proc/PID/fd` | 服务实际限制和打开数 | 全系统容量根因 |

先保存必要日志片段、当前配置和容量快照。`logrotate -d` 用于预演；不得把 debug 输出当作已经轮转。轮转涉及 `postrotate` 时，需审查它是否精确针对获批服务及失败行为。

## 4. 诊断推理与排除

| 观察组合 | 候选方向 | 还需验证 | 不应直接做的事 |
|---|---|---|---|
| `df -h` 高、`df -i` 正常、单个日志增长 | 字节容量/保留或异常日志量 | 生成速率、轮转状态、业务错误 | 盲删正在写的日志 |
| `df -i` 100%、字节仍可用 | inode 耗尽/小文件风暴 | 文件数来源、创建者、保留策略 | 仅扩容 LV |
| `lsof +L1` 有大文件 | 删除后 fd 未关闭 | 进程、轮转/reopen、服务健康 | 反复删除同一路径 |
| 日志轮转正常但 fd 接近 limit | 句柄限制或泄漏 | PID limit、fd 类型/趋势 | 只调 logrotate |
| 轮转后新日志未生成 | 权限、路径、postrotate/reopen 问题 | 服务日志、owner/mode、配置 | 禁用日志记录 |

## 5. 安全边界、受控变更与回滚

清理前确认文件系统、目录、服务和保留要求，先保留事故证据。禁止盲目删除正在使用的日志、禁用日志、只增加磁盘而不处理来源，或忽略 inode。使用获批测试副本验证 logrotate；对服务限制只做最小范围变更，并按 LIN-03 的实际 PID 方法验证。

成功标准：`df -h` 与 `df -i` 低于约定阈值；轮转后有正确 owner/mode 的新日志；服务能写入新日志且 fd 使用稳定；健康请求正常。停止条件：目标不在批准范围、日志是取证/保留对象、删除后空间不释放、轮转影响无关服务或描述符仍增长。回滚为恢复旧配置、停止进一步清理，必要时恢复已归档文件，并按变更记录恢复服务设置。

## 6. 完整合成证据案例

**题面**：测试机 `/var/log` 100%，`demo-api` 同时报无法打开新文件。有人建议删除所有 `*.log` 并加大磁盘。

**证据**：`df -hT /var/log` 为 100%，`df -i` 为 42%。`du -xhd1` 显示 `/var/log/demo-api` 占 18 GiB。该服务的 logrotate stanza 缺 `postrotate` reopen，预演显示将轮转但不会通知服务。`lsof +L1` 显示一个已删除的 12 GiB `demo-api.log.1` 仍被 PID 持有。`/proc/PID/limits` 的 nofile 1024，当前 fd 为 1017。

**推理**：字节容量由日志增长与删除后仍打开文件共同造成，非 inode 问题；服务 fd 接近限制是独立风险。盲删只会制造更多已删除但仍占用的文件。

**受控方案**：保存必要日志和原 stanza；在测试环境为该服务配置已批准的精确 reopen 机制，先 `logrotate -d` 验证，再受控轮转并确认旧 fd 关闭、新日志生成。仅对 `demo-api` 建立最小 `LimitNOFILE` drop-in，重启后验证新 PID 限制与 fd 趋势。观察 15 分钟的容量、inode、日志写入、错误率和 fd 数。失败则恢复原轮转/限制配置，停止清理并保留现有证据。

## 7. 常见错误与反例

- `rm` 后空间未下降通常提示仍有打开 fd，不表示删除命令失败。
- `df -h` 正常不能排除 inode 耗尽。
- `logrotate -d` 不执行轮转，不能当恢复证据。
- 增加 `LimitNOFILE` 不能修复描述符泄漏。
- 压缩/缩短保留期可能违反留存义务，必须有批准。

## 8. 渐进练习与 A/B/C/D 变体

### A：基础识别
给出 `df -h`、`df -i` 和 `du` 输出，说明是字节、inode 还是尚需检查已删除 fd。

### B：相邻症状
轮转文件出现，但服务仍写旧文件。提出不重启未知服务的最小证据与 reopen 验证计划。

### C：干扰与约束
磁盘高、inode 高、fd 也接近上限，但只允许修改一个测试服务的轮转配置。写出优先级、保留证据和停止条件。

### D：综合复盘
评审容量来源、轮转 dry-run、服务重开、限制变更、观察指标、回滚和保留合规性是否完整。

## 9. 权威阅读与版本锁定

- [logrotate(8)](https://man7.org/linux/man-pages/man8/logrotate.8.html)
- [logrotate.conf(5)](https://man7.org/linux/man-pages/man5/logrotate.conf.5.html)
- [df(1)](https://www.gnu.org/software/coreutils/manual/html_node/df-invocation.html)
- [getrlimit(2)](https://man7.org/linux/man-pages/man2/getrlimit.2.html)

logrotate 配置、服务 reopen 机制、默认 limits 与 journal/log 路径依发行版和服务版本而异。记录 logrotate、systemd、服务及文件系统版本，并以目标系统配置基线、日志留存规则和获批运行手册为准。