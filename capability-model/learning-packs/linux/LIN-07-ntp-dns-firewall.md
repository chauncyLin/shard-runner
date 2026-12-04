# LIN-07：NTP、DNS 与防火墙访问异常

**适用能力**：把时间同步、名称解析、端口可达性拆成独立证据链，并在同一测试端点完成验证与回滚。  
**后续考核**：[LIN-07](../../scenario-packs/linux-authority-pack.md#lin-07ntpdns-与防火墙访问异常)  
**独立练习证据包**：[LIN-07 A/B/C/D 变体](../../practice-packs/linux/LIN-07-ntp-dns-firewall-variants.md)  
**学习前提**：理解时间戳、DNS 查询、TCP/UDP 端口与最小防火墙规则；只修改批准的测试配置。

---

## 1. 学完后应能做到什么

1. 为认证偏差、解析失败和端口不可达分别定义症状、端点、时间窗与成功标准。
2. 解读同步状态/时间源、resolver 配置和 DNS 响应码/TTL、目标端口连接及对应防火墙规则。
3. 说明 DNS 成功、时间同步成功和端口可达之间互不蕴含。
4. 保存旧配置，以最小测试范围变更，并使用同一端点复测后回滚。

## 2. 系统模型、术语与前置知识

认证协议常将令牌签发时间、过期时间和本机时钟比较；时钟偏差会造成认证失败，即使 DNS 和 TCP 正常。DNS 将名称解析为记录，响应码（例如 `NOERROR`、`NXDOMAIN`、`SERVFAIL`）和 TTL 描述本次解析结果与缓存语义，不能证明目标服务端口监听。

防火墙按方向、协议、源/目的地址、端口、接口和状态匹配。端口不可达可能来自 listener、主机规则、路径规则、回程路径或服务响应。诊断必须从同一测试客户端到同一目标 IP:port 进行，避免不同 resolver、不同路径或不同时间造成假比较。

## 3. 命令、配置与证据解释

| 证据 | 回答什么问题 | 不能单独证明什么 |
|---|---|---|
| `timedatectl status`、`chronyc tracking/sources`（适用时） | 本机同步状态、选定源、偏差线索 | 认证服务本身正确 |
| `/etc/resolv.conf`、`resolvectl status` | 使用哪些 resolver/搜索域 | 查询一定成功或目标端口可达 |
| `dig @resolver name A` | 特定 resolver 的响应码、记录、TTL | 应用使用相同 resolver/缓存 |
| `getent hosts name` | 系统 NSS 视角的名称结果 | DNS 服务器返回细节 |
| `nc -vz -w 3 IP port` 或获批健康请求 | 特定地址/端口的连接结果 | TLS/应用语义正确 |
| `nft list ruleset` 或 `firewall-cmd --list-*` | 当前本机规则及匹配条件 | 中间网络设备策略 |

记录查询名、resolver IP、返回 IP、TTL、客户端、目标端口和测试时刻。避免用没有目标的“DNS 正常”或“防火墙已开”作结论。

## 4. 诊断推理与排除

| 观察组合 | 候选方向 | 还需验证 | 不应直接做的事 |
|---|---|---|---|
| 同步未启用/偏差超服务容忍度 | 时间链路候选 | 实际时间源、认证日志、同端点复测 | 修改 DNS |
| `dig` 返回 `SERVFAIL`，`getent` 间歇失败 | resolver/upstream 候选 | 多次受限查询、resolver 日志/配置 | 把 IP 写死为长期修复 |
| DNS 返回预期 IP，但 TCP timeout | listener/防火墙/路径候选 | `ss`、目标规则、同端点连接 | 宣称 DNS 修复端口 |
| TCP 成功、认证仍失败 | 应用/TLS/时间语义候选 | 证书、令牌时间、服务日志 | 全局放通防火墙 |
| 一台客户端失败、另一台成功 | 客户端配置/路径差异 | 两端 resolver、时间、规则、路由 | 直接改服务端全局配置 |

## 5. 安全边界、受控变更与回滚

三条链分别变更，不能用一次全局修改掩盖结果。只允许对获批测试主机/测试服务使用精确 resolver、时间源或五元组防火墙规则；保存原配置和规则 ID。禁止全局放开防火墙、跳过 DNS 响应码/TTL、或把所有症状归于 DNS。

成功标准：同一测试端点显示已同步或偏差符合服务门槛；指定 resolver 返回预期响应码和地址；指定 IP:port 完成连接及健康请求。停止条件：出现非目标规则命中、返回地址异常、时间源不可信或任何变更扩大范围。回滚为恢复旧配置/规则，重新加载获批服务，并复测原基线。

## 6. 完整合成证据案例

**题面**：测试服务提示“token not yet valid”，同时 `api.test.example` 偶发解析失败，`443` 连接超时。

**证据**：`timedatectl` 显示未同步且本机比批准时间源慢 140 秒。`dig @192.0.2.53 api.test.example A` 在失败时返回 `SERVFAIL`，成功时返回 `192.0.2.20`、TTL 30。固定 IP 的 `nc -vz -w 3 192.0.2.20 443` 超时。目标主机 listener 正常，但其本机规则缺少来自 `192.0.2.10` 到 TCP/443 的测试允许项。

**推理**：这是三条独立链：时钟偏差可解释认证；resolver `SERVFAIL` 可解释名称失败；固定 IP 仍超时且规则缺失可解释端口不可达。DNS 成功没有证明 443 可达。

**受控方案**：分别恢复批准时间源、向 resolver 团队提交限定查询证据、仅增加 `192.0.2.10 → 192.0.2.20:443/tcp` 临时测试规则并记录句柄。用同一客户端复测三项；观察 15 分钟。若任何结果异常，移除临时规则、恢复旧配置，并保持证据以升级处理。

## 7. 常见错误与反例

- `dig` 成功不表示应用走同一 resolver、同一缓存或同一地址族。
- 能连 TCP/443 不表示 TLS、HTTP 或认证成功。
- 时钟“看起来接近”不替代同步状态和服务允许偏差。
- 仅打开入站规则可能忽略方向、接口和回程。
- 将 IP 硬编码会绕过当前故障，但会破坏服务发现与后续切换。

## 8. 渐进练习与 A/B/C/D 变体

### A：基础识别
为一个认证错误写出时间、DNS、端口三条最小证据链及各自一个成功标准。

### B：相邻症状
`dig` 得到正确 A 记录但 HTTPS 失败。列出 listener、规则和应用层证据，解释为何不改 resolver。

### C：干扰与约束
授权只能在单一测试客户端修改临时规则，且 DNS 记录 TTL 为 10 秒。制定证据采集顺序、保留旧配置和停止条件。

### D：综合复盘
输出带时间线、三条独立结论、端点/响应码/规则匹配、风险、验证窗口和每项回滚的故障报告。

## 9. 权威阅读与版本锁定

- [timedatectl](https://www.freedesktop.org/software/systemd/man/latest/timedatectl.html)
- [chrony documentation](https://chrony-project.org/doc/)
- [BIND 9 Administrator Reference Manual](https://bind9.readthedocs.io/)
- [nft(8)](https://man7.org/linux/man-pages/man8/nft.8.html)

时间同步守护进程、resolver 与防火墙后端会随发行版不同。记录 `timedatectl`、chrony/BIND/NetworkManager 和防火墙工具版本，按目标发行版和批准网络策略执行。