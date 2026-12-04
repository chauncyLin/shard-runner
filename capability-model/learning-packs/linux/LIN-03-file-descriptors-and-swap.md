# LIN-03：文件句柄不足与 swap 设置

**适用能力**：区分描述符泄漏、进程/服务/系统限制与内存压力，并以最小范围变更验证和回滚。  
**后续考核**：[LIN-03](../../scenario-packs/linux-authority-pack.md#lin-03文件句柄不足与-swap-设置)  
**独立练习证据包**：[LIN-03 A/B/C/D 变体](../../practice-packs/linux/LIN-03-file-descriptors-and-swap-variants.md)  
**学习前提**：理解进程、`/proc`、systemd 与虚拟内存；只修改获批服务或测试 shell。

---

## 1. 学完后应能做到什么

1. 从“too many open files”定位到具体 PID、服务、软/硬限制、实际打开数和配置来源。
2. 说明 `RLIMIT_NOFILE`、systemd `LimitNOFILE=`、PAM/`ulimit`、`fs.file-max` 的作用域差异。
3. 以 swap in/out、内存压力和业务影响判断是否需要讨论 swap，而非把它当句柄修复。
4. 保存原值，在新测试进程验证生效值，并提供停止与恢复步骤。

## 2. 系统模型、术语与前置知识

文件描述符是进程引用打开文件、socket、pipe 等内核对象的整数句柄。进程先受自身软/硬 `RLIMIT_NOFILE` 限制，再受系统可分配资源影响。提高上限不能关闭泄漏：打开数持续净增长仍会再次耗尽资源。

swap 是内存页的后备空间；它与文件描述符表是不同资源。`vm.swappiness` 影响回收时的倾向，不能解释或修复 `EMFILE`。判断内存压力需要同窗的 `si`/`so`、可用内存、OOM/回收证据和延迟，而非单个“内存使用率”。

## 3. 命令、配置与证据解释

| 证据 | 回答什么问题 | 不能单独证明什么 |
|---|---|---|
| `systemctl show demo.service -p LimitNOFILE` | 服务 manager 配置的限制 | 已运行进程实际继承值 |
| `cat /proc/PID/limits` | 指定 PID 当前软/硬限制 | 配置文件由哪里设定 |
| `ls /proc/PID/fd | wc -l` | 该 PID 当前打开描述符数量 | 每类描述符是否泄漏 |
| `lsof -p PID`（获批时） | 文件、socket 等描述符类型和路径 | 系统全局上限根因 |
| `sysctl fs.file-max`、`cat /proc/sys/fs/file-nr` | 系统级分配边界/使用趋势 | 单服务应该提高限制 |
| `vmstat 1`、`free -h`、`swapon --show` | swap 活动、内存概览、后备空间 | 某个参数改动一定有益 |

配置来源需逐层追踪：shell 的 `ulimit -n` 只影响其子进程；PAM limits 对登录会话有效；systemd unit/drop-in 的 `LimitNOFILE=` 对该服务生效。不要把看到的任一数字直接当作实际生效值。

## 4. 诊断推理与排除

| 观察组合 | 候选方向 | 还需验证 | 不应直接做的事 |
|---|---|---|---|
| 打开数接近 PID soft limit，数量稳定 | 服务限制偏低 | 正常并发基线、hard limit、配置来源 | 改全局 `fs.file-max` |
| 打开数随请求持续增长，删除/关闭不回落 | 描述符泄漏 | 类型分布、代码/连接池、重启后趋势 | 只永久提高限制 |
| 多进程合计与系统 `file-nr` 持续接近边界 | 系统级资源压力 | 主要进程、容量规划、业务峰值 | 随意调大所有服务 |
| `si`/`so` 持续、延迟同窗上升 | 内存换页候选 | 工作集、cgroup、OOM、基线 | 用 swap 参数替代句柄诊断 |
| swap 可用但 `si`/`so` 为零 | 无换页证据 | 其他延迟原因 | 仅因 swap 存在就改 `swappiness` |

## 5. 安全边界、受控变更与回滚

只在测试 shell 或获批 `demo.service` 使用最小变更。例如先创建 unit drop-in 并记录旧值，而不是永久修改全局限制。修改 systemd 配置后需要 `systemctl daemon-reload`，仅重启获批测试服务，再读取新 PID 的 `/proc/PID/limits` 验证。

停止条件：目标不是批准服务、实际打开数继续异常增长、内存/错误率恶化，或变更未在预期范围生效。回滚：移除 drop-in 或恢复原值，`daemon-reload`，在批准窗口重启测试服务，并复核新 PID 限制。所有值、时间和服务名写入变更记录。

## 6. 完整合成证据案例

**题面**：测试 `demo-api.service` 报 `EMFILE: too many open files`。有人提出将全局 `fs.file-max` 加倍并把 `vm.swappiness` 改为 1。

**证据**：`systemctl show` 返回 `LimitNOFILE=1024`；当前 PID `/proc/PID/limits` 的 soft limit 为 1024；`/proc/PID/fd` 为 1019，且多数是到同一上游的 socket。`file-nr` 远低于 `file-max`。`vmstat 1` 的 `si`、`so` 均为 0。

**推理**：证据支持服务级限制与连接使用接近上限；不支持系统级文件表耗尽或交换压力。仍需检查连接是否应关闭，因此不能把提高限制当最终根因修复。

**受控方案**：保存 unit 与原值，为测试服务创建最小 `LimitNOFILE=4096` drop-in，reload 后仅重启该服务。成功标准：新 PID 实际限制为 4096，压测中错误消失且描述符数不持续无界增长。若仍增长或错误率上升，恢复 drop-in、重启测试服务，并交给应用团队调查连接生命周期。

## 7. 常见错误与反例

- `ulimit -n` 在交互 shell 成功，不代表 systemd 服务会继承它。
- 打开数低于限制时仍可能因为其他资源或应用错误失败。
- 用 `lsof` 观察到许多 socket，不等于已证明泄漏；需要趋势和预期生命周期。
- 修改 `swappiness` 不会增加文件描述符上限。
- 永久全局参数变更没有缩小风险，也会掩盖真实容量或泄漏问题。

## 8. 渐进练习与 A/B/C/D 变体

### A：基础识别
解释 PID 的 soft/hard limit、当前打开数和 `fs.file-max` 各自约束什么；为 `demo.service` 指出应读的两个证据。

### B：相邻症状
打开数为 200、soft limit 为 4096，但有 `EMFILE` 日志。列出需要先确认的 PID、容器/子进程和时间关联，避免误改限制。

### C：干扰与约束
同窗出现慢请求、swap 存在、socket 数增长。授权仅允许测试服务 drop-in。写出如何分别验证换页、服务限制和泄漏，并定义停止条件。

### D：综合复盘
提交变更前后限制、描述符趋势、swap 证据、风险、验证窗口和回滚命令层级的评审文档；明确未解决的应用泄漏假设。

## 9. 权威阅读与版本锁定

- [getrlimit(2)](https://man7.org/linux/man-pages/man2/getrlimit.2.html)
- [proc(5)](https://man7.org/linux/man-pages/man5/proc.5.html)
- [Linux kernel `/proc/sys/fs/` documentation](https://docs.kernel.org/admin-guide/sysctl/fs.html)
- [systemd.exec](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html)

限制继承、cgroup 和 sysctl 默认值依发行版与 systemd 版本而异。记录发行版、内核、systemd 版本和当前 unit/drop-in；以目标版本文档与批准配置基线为准。