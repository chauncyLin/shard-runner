# LIN-04：systemd 启动失败与反复重启

**适用能力**：依据 unit、状态、限定日志窗口、ExecStart 与依赖声明定位启动失败和 restart loop。  
**后续考核**：[LIN-04](../../scenario-packs/linux-authority-pack.md#lin-04systemd-启动失败与反复重启)  
**独立练习证据包**：[LIN-04 A/B/C/D 变体](../../practice-packs/linux/LIN-04-systemd-failure-recovery-variants.md)  
**学习前提**：理解进程退出码、路径/权限、环境变量和服务依赖；仅操作获批测试单元。

---

## 1. 学完后应能做到什么

1. 区分 `Unit`、`Service`、`Install` 段和运行时状态。
2. 以 `systemctl status`、`journalctl -u --since/--until`、unit 内容和退出信息建立因果链。
3. 区分 ExecStart 路径/参数、权限、环境、依赖排序和 restart policy 问题。
4. 保存旧单元，做最小修改，`daemon-reload` 后验证稳定窗口并可恢复。

## 2. 系统模型、术语与前置知识

systemd 根据 unit 文件构建启动事务。`Requires=` 表示需求关系，`After=` 只规定排序，不能单独保证依赖存在。`ExecStart=` 的命令、用户、工作目录、环境与权限共同决定进程能否启动。进程很快以非零退出而 `Restart=on-failure` 生效时，manager 会形成 restart loop；反复启动会覆盖时序并增加噪声，不是诊断。

`daemon-reload` 重新读取 unit 文件，不等于启动服务。`restart` 改变运行状态；在尚未取证前不应成为首选。运行时实际 unit 可能由主文件、drop-in 和环境文件共同构成，必须读 `systemctl cat demo.service` 而不是猜测单一路径。

## 3. 命令、日志与配置解释

| 证据 | 回答什么问题 | 不能单独证明什么 |
|---|---|---|
| `systemctl status demo.service` | 当前 active/failed 状态、最近退出码、部分日志 | 完整历史或根因 |
| `systemctl cat demo.service` | 主 unit 与 drop-in 合成内容 | 当前进程一定使用了新修改 |
| `journalctl -u demo.service --since '...' --until '...'` | 失败前后时间线、stderr、依赖提示 | 所有系统组件均正常 |
| `systemctl show demo.service -p ExecStart -p Restart -p User -p Environment` | manager 已解析的关键属性 | 文件/依赖真实可用 |
| `systemctl list-dependencies demo.service` | 依赖图 | 排序、健康或网络可用性 |

读取日志时记录时区与窗口。`status=203/EXEC` 等状态是继续查路径、可执行位、解释器或挂载的线索，不应脱离日志版本硬背。

## 4. 诊断推理与排除

| 观察组合 | 候选方向 | 下一步证据 | 不应直接做的事 |
|---|---|---|---|
| `ExecStart` 立即失败，日志报 not found/permission | 路径、解释器、权限或挂载 | `namei -l`、文件 owner/mode、unit User | 加大 RestartSec 后重试 |
| 服务启动但缺环境变量/配置 | EnvironmentFile、WorkingDirectory、凭据 | 合成 unit、配置可读性 | 将变量写入全局 shell |
| 依赖处于 failed/inactive | 依赖缺失或启动顺序 | `list-dependencies`、依赖状态、`Requires`/`After` | 修改无关服务 |
| 退出后短时间反复尝试 | restart policy 与进程失败共同作用 | 首次退出原因、StartLimit 记录 | 无限 `systemctl restart` |
| 单元正常 active 但接口不可用 | 应用就绪/监听/下游问题 | 健康检查、端口与访问日志 | 把 active 当业务健康 |

## 5. 安全边界、受控变更与回滚

先复制/版本化当前 unit 与 drop-in，保留失败日志窗口。一次仅改一个可验证因素，如修正测试脚本绝对路径或新增已批准的 `After=`。执行 `daemon-reload` 后仅启动获批 `demo.service`。

稳定成功标准：服务在约定观察窗口内保持 active，进程不重启，健康请求和所需依赖顺序正确。停止条件：目标不是测试单元、依赖影响扩大、连续失败达到阈值或日志出现数据风险。回滚为恢复旧 unit/drop-in，`daemon-reload`，停止/启动获批测试服务并复核原状态。

## 6. 完整合成证据案例

**题面**：测试机的新 `reporter.service` 启动后每 2 秒重启一次。

**证据**：`systemctl cat` 显示 `ExecStart=/opt/reporter/bin/reporter --config /etc/reporter.yml`、`Restart=on-failure`。`status` 显示 `status=203/EXEC`。限定 `journalctl` 窗口重复出现 `Permission denied`；文件存在但 owner 为 root、mode 为 `0700`，而 unit 使用 `User=reporter`。依赖服务为 active。

**推理**：同一退出码、日志和权限支持“执行身份无执行权限”；不支持依赖未就绪。restart loop 是结果，不是根因。

**最小修复**：保存旧 unit 与文件模式，只在测试文件上调整为获批的 owner/mode，或经评审改为可读执行的部署产物。无需改 restart 策略。`daemon-reload` 仅在 unit 有改动时执行；启动测试服务并观察 10 分钟、检查健康端点与 journal 无新失败。若出现异常，恢复旧权限/版本，停止服务并按变更记录处理。

## 7. 常见错误与反例

- `After=` 不会拉起依赖，`Requires=` 也不保证依赖已完成业务就绪。
- `daemon-reload` 不会自动应用到已运行进程。
- 删除 journal 或持续重启会损失最有价值的首次失败证据。
- `active (running)` 不能替代端口、健康检查或功能验证。
- 覆盖 unit 前不保存旧版本，会失去可靠回滚。

## 8. 渐进练习与 A/B/C/D 变体

### A：基础识别
给出 unit 与 `status=203/EXEC`，列出三项只读证据并解释它们分别排除什么。

### B：相邻症状
服务为 active，但依赖 API 返回 503。说明为什么不应修改 `Restart=`，并写出应用就绪证据。

### C：干扰与约束
日志同时显示环境文件缺失和依赖刚启动。授权仅修改测试 unit。提出最小先后顺序、成功标准和停止条件。

### D：综合复盘
输出含失败时间线、根因置信度、修改 diff、依赖验证、10 分钟稳定窗口和旧 unit 恢复方法的评审报告。

## 9. 权威阅读与版本锁定

- [systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)
- [systemd.unit](https://www.freedesktop.org/software/systemd/man/latest/systemd.unit.html)
- [systemctl](https://www.freedesktop.org/software/systemd/man/latest/systemctl.html)
- [journalctl](https://www.freedesktop.org/software/systemd/man/latest/journalctl.html)

unit 语义与退出状态会随 systemd 版本和发行版补丁变化。记录 `systemd --version`、实际合成 unit 与日志时间窗，以目标系统手册为准。