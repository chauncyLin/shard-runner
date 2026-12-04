# LIN-06 LVM 扩容后挂载失败：可执行变体练习包

> 所有设备名、UUID 和容量为合成数据。仅对有快照/备份、获批且可停止的测试卷练习；不进行缩容、格式化或破坏性修复。

## 变体 A：LV 已扩但文件系统未扩
### 初始背景
测试挂载点 `/data-test` 仍显示 20 GiB，团队认为 LVM 扩容失败。
### 可提供证据
```text
findmnt /data-test: /dev/mapper/vgtest-lvdata ext4
lvs: vgtest/lvdata 40.00g
 df -h /data-test: 20G 18G 2G 90%
lsblk -f: /dev/mapper/vgtest-lvdata ext4 UUID=aaaa
```
### 学习者应请求的下一步
确认备份/快照、文件系统类型、支持的扩展流程与挂载状态。
### 参考判断
LV 为 40 GiB 而 ext4 仍 20 GiB，支持文件系统未扩展；不能凭名称操作其他 LV。
### 安全边界、验证与回滚
先记录链路和原始输出；只在测试卷按文件系统支持流程扩展。验证 `findmnt`、容量和测试读写；异常即停止并进入获批恢复流程。

## 变体 B：满盘实际是 inode 耗尽
### 初始背景
应用报“no space left”，有人提议给 `/data-test` 扩容。
### 可提供证据
```text
df -h /data-test: 20G 7G 13G 35%
df -i /data-test: IUse%=100%
find /data-test/cache -xdev -type f：约 1,980,000 个小文件
```
### 可选干扰信息
VG 还有 100 GiB 空闲。
### 学习者应请求的下一步
请求文件来源、保留策略和获批测试清理/聚合方案。
### 参考判断
字节容量充足而 inode 已耗尽，扩 LV 不解决根因；必须处理小文件生命周期。
### 安全边界、验证与回滚
禁止无范围删除；先在测试路径产生候选列表、批准数量和恢复计划。验证 inode 使用下降且应用能创建测试文件。

## 变体 C：挂载失败不能只怪扩容
### 初始背景
扩容后重启，`/data-test` 未挂载。
### 可提供证据
```text
findmnt /data-test：无输出
/etc/fstab：UUID=bbbb /data-test ext4 defaults 0 2
blkid /dev/mapper/vgtest-lvdata：UUID=aaaa TYPE="ext4"
journal: dependency failed for /data-test
```
### 学习者应请求的下一步
确认 fstab 历史、设备链路和已批准的备份，不先格式化或强制修复。
### 参考判断
fstab UUID 与实际文件系统不一致；扩容时间相关但未证明其直接造成问题。
### 安全边界、验证与回滚
备份 fstab；在测试窗口做最小 UUID 修正并验证挂载、读写和重启。失败即还原 fstab 并停止。

## 变体 D：扩容方案复盘
### 初始背景
同主机两个相似命名 LV，一个业务卷容量满，一个测试卷刚扩容。
### 任务
提交从挂载点到 PV 的证据链、数据保护前提、受控步骤、验证、停止和恢复边界。
### 参考判断
合格答案以 UUID、mapper 路径和 `findmnt` 证明对象，不以名称猜测；明确扩 LV 与扩文件系统的区别。
### 安全边界、验证与回滚
缺少备份/快照或对象链路即不执行。禁止触及无关卷；所有改动保留原配置和恢复路径。

## 定向复训映射
| 薄弱表现 | 下次优先变体 |
|---|---|
| 混淆 LV 与文件系统容量 | A |
| 只看 df -h 不看 inode | B |
| 将时间相关当作因果 | C |
| 无数据保护或回滚 | D（LIN-06B） |
