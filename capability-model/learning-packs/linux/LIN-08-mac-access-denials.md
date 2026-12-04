# LIN-08：SELinux 或 AppArmor 拒绝访问

**适用能力**：依据拒绝记录、服务身份、目标路径/capability 与现有策略，实施最小权限修复并验证正反访问。  
**后续考核**：[LIN-08](../../scenario-packs/linux-authority-pack.md#lin-08selinux-或-apparmor-拒绝访问)  
**独立练习证据包**：[LIN-08 A/B/C/D 变体](../../practice-packs/linux/LIN-08-mac-access-denials-variants.md)  
**学习前提**：理解 DAC 与 MAC、进程身份、文件标签/配置文件；只加载获批测试规则。

---

## 1. 学完后应能做到什么

1. 解释为什么传统 owner/mode 正确时仍可能被 SELinux/AppArmor 拒绝。
2. 从 AVC 或 AppArmor 拒绝记录关联服务/进程、操作、路径或 capability 与预期业务目的。
3. 在 label、boolean、受审校策略模块或 profile 规则中选择最小范围的测试修复。
4. 同时验证目标访问被允许、无关访问仍被拒绝，并能恢复旧规则。

## 2. 系统模型、术语与前置知识

DAC（用户、组、mode、ACL）决定常规访问；MAC 由安全策略进一步约束，即使 DAC 允许也可拒绝。SELinux 将主体与客体标记为 context/type，并由 policy 决定允许关系；AppArmor 将程序路径绑定到 profile，再按路径/capability 规则限制。两者的关键问题都是：**哪个受限进程，为合法业务目的，需要对哪个对象执行什么操作？**

拒绝日志是调查入口，不是自动放行指令。一条拒绝可源于错误 label/profile、配置路径变更、真实越权、生成文件 context 继承错误或缺失 capability。关闭 enforcing/complain 或写出通配无限制规则会破坏隔离，不能作为修复。

## 3. 日志、标签与规则解释

| 证据 | 回答什么问题 | 不能单独证明什么 |
|---|---|---|
| SELinux `getenforce`、`sestatus` | 是否启用/强制、策略概览 | 某次访问为何合法 |
| AVC（audit/journal） | source/target context、class、permission、时间 | 应该允许该访问 |
| `ls -Z`、`ps -eZ`、`matchpathcon` | 文件/进程实际和预期 context | 现有 policy 允许关系 |
| `ausearch -m AVC -ts ...`（适用时） | 限定窗口的拒绝集合 | 所有应用日志因果关系 |
| AppArmor `aa-status`、journal/audit profile denial | profile 是否加载、拒绝的程序/路径/操作 | 规则应直接放宽 |
| profile 及其 include | 实际约束与局部规则来源 | 业务目的合理 |

首先确认拒绝时间与失败请求相同，再验证服务身份和目标路径。不要依据单条日志自动生成并加载 policy；它可能允许未被业务审查的动作。

## 4. 诊断推理与排除

| 观察组合 | 候选方向 | 还需验证 | 不应直接做的事 |
|---|---|---|---|
| AVC target type 与标准路径预期不同 | 文件误标/迁移后 context 丢失 | `matchpathcon`、部署方式、合法路径 | 全局 permissive |
| 仅新目录被 profile 拒绝 | AppArmor 路径规则缺失 | 业务是否应读/写、精确操作 | `/** rw,` 通配放行 |
| 无拒绝记录、DAC 本身拒绝 | owner/mode/ACL 或应用身份问题 | `namei -l`、ACL、服务 User | 改 MAC policy |
| 拒绝 capability | 最小 capability 或设计问题 | 操作必要性、替代设计、现有规则 | 直接允许所有 capability |
| 同策略下无关路径也能访问 | 规则过宽 | 负向测试、路径模式 | 宣称修复完成 |

## 5. 安全边界、受控变更与回滚

先确认业务访问具有批准目的，保留原 label/profile/规则和拒绝日志。优先恢复正确的既有标签或添加精确、已审校的规则；仅在测试范围加载。禁止关闭 SELinux/AppArmor、使用无限制 allow、或只按单条拒绝改变全局策略。

成功标准有两个：目标服务在批准路径上完成指定读/写/连接；同服务对相邻未批准路径或 capability 仍被拒绝。停止条件：规则匹配范围超出预期、无法说明业务目的、出现额外拒绝/允许、或需要改变全局强制模式。回滚为恢复原 context/profile/模块，重新加载已批准规则并复测负向访问。

## 6. 完整合成证据案例

**题面**：测试 `reporter.service` 无法读取获批目录 `/srv/reports/incoming`，日志有 AVC。管理员提议执行 `setenforce 0`。

**证据**：服务 `ps -eZ` 为 `system_u:system_r:reporter_t`；AVC 指其对 `/srv/reports/incoming/a.csv` 的 `report_data_t` 执行 `read` 被拒绝。`matchpathcon /srv/reports/incoming/a.csv` 显示部署标准应为 `reporter_input_t`；相邻 `/srv/private` 的 context 不同且不在业务范围。DAC owner/mode 对服务用户已允许。

**推理**：服务、时间、操作和预期 context 支持“部署后标签未按标准恢复”。关闭 enforcing 会允许远超目标的访问，违反最小权限。

**受控方案**：在测试目录使用获批的持久标签规则/部署流程恢复为 `reporter_input_t`，保留原 context。验证服务能读取该目录的批准文件，并尝试读取 `/srv/private`，预期仍拒绝。若标签与标准不匹配或负向测试失败，恢复原标签、停止加载变更并提交策略审校。

## 7. 常见错误与反例

- `chmod 777` 不会绕过 MAC，且会扩大 DAC 风险。
- 一条 AVC 不意味着这项访问合法或应该永久允许。
- `audit2allow` 类建议只能作为审查输入，不能替代业务范围判断。
- permissive/complain 模式可改变诊断可见性，不是生产修复。
- 只做正向测试会掩盖规则过宽。

## 8. 渐进练习与 A/B/C/D 变体

### A：基础识别
给出 AVC 的 source type、target type、class 和 permission，说明还缺哪两项业务证据。

### B：相邻症状
服务报 permission denied，但没有 AVC，`namei -l` 显示父目录无执行权限。说明为何先修 DAC 而非写 SELinux 规则。

### C：干扰与约束
一个新路径发生 AVC，另一个无关路径也被读取；仅可修改测试 label。写出最小修复、正负验证和停止条件。

### D：综合复盘
提交拒绝时间线、合法目的、最小规则/标签变更、匹配范围、正负测试、风险与回滚的策略评审。

## 9. 权威阅读与版本锁定

- [SELinux Project documentation](https://selinuxproject.org/page/Main_Page)
- [SELinux userspace documentation](https://github.com/SELinuxProject/selinux/wiki)
- [AppArmor documentation](https://apparmor.net/documentation/)
- [auditd `ausearch` manual](https://man7.org/linux/man-pages/man8/ausearch.8.html)

SELinux policy、AppArmor profile 语法和日志字段依发行版版本而变。记录 policy/profile 包版本、enforcing 状态和当前规则来源，并以本机厂商文档及获批安全策略为准。