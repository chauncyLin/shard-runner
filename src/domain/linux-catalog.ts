import type { KnowledgeBaseDraft } from "./governance.js";
import { ids, type ContentVersionId, type LearningUnitId } from "./identifiers.js";
import type { Question } from "./question.js";
import type { ScenarioSimulation } from "./scenario.js";
import type { SourceRecord } from "./source.js";

/** 有限且必修的 Linux 运维主题集合。 */
export const linuxOperationsTopics = [
  "Linux 性能", "网络故障排查", "系统参数", "systemd", "Shell 脚本", "LVM", "NTP", "DNS", "防火墙配置", "SELinux", "AppArmor", "logrotate", "ulimit",
] as const;

const linuxDomainId = ids.knowledgeDomain("linux-operations");

const unitDefinitions = [
  {
    slug: "linux-performance", topic: "Linux 性能", objective: "诊断 CPU、内存和磁盘 I/O 异常，并引用支持结论的命令输出。",
    content: "使用 top 识别 CPU 占用者，使用 vmstat 区分可运行队列压力、内存压力和交换活动，使用 iostat 识别设备饱和情况，并使用 sar 对比 CPU、内存和磁盘 I/O 历史记录。提出有限范围的修复措施前，记录异常资源及相关输出。",
    source: ["procps-ng top 手册", "https://man7.org/linux/man-pages/man1/top.1.html"], answer: "iostat",
  },
  {
    slug: "network-troubleshooting", topic: "网络故障排查", objective: "根据端点和数据包证据诊断端口冲突、连接超时和丢包。",
    content: "使用 ss 和 netstat 识别监听器及端点状态。使用带有精确主机、端口和接口过滤条件的 tcpdump 捕获 SYN、重传、重置或丢包证据。说明受影响的端点或数据包证据，且不得在已批准目标范围外进行捕获。",
    source: ["iproute2 ss 手册", "https://man7.org/linux/man-pages/man8/ss.8.html"], answer: "ss",
  },
  {
    slug: "system-parameters", topic: "系统参数", objective: "安全调整文件描述符限制和交换设置，验证变更，并恢复变更前的值。",
    content: "变更前记录 /proc/sys/fs/file-max、ulimit -n 和 swappiness。仅应用已批准且范围有限的变更，在新 shell 或进程中验证生效值，并通过恢复记录的值后再次验证来执行文档化的回滚。",
    source: ["Linux 内核 sysctl 文档", "https://docs.kernel.org/admin-guide/sysctl/index.html"], answer: "swappiness",
  },
  {
    slug: "systemd", topic: "systemd", objective: "编写并维护 systemd 单元，解决启动失败、意外重启和依赖关系失败问题。",
    content: "编写包含 [Unit]、[Service] 和 [Install] 段的明确单元。运行 systemctl daemon-reload，检查 systemctl status 和 journalctl -u，然后诊断失败的 ExecStart、重启循环或未满足的 After/Requires 依赖关系。仅在沙箱或已批准的非生产环境中，通过恢复先前单元并重新加载来回滚。",
    source: ["systemd.service 手册", "https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html"], answer: "daemon-reload",
  },
  {
    slug: "shell-scripting", topic: "Shell 脚本", objective: "使用 Shell 或 Python 执行检查、日志分析和批量工作，并记录试运行或有限目标验证。",
    content: "编写具有严格输入验证的检查和日志分析脚本。对于批量操作，要求使用 --dry-run 或显式的有限目标列表，记录拟操作的目标，并在任何已批准执行前验证结果数量。保留命令记录和撤销步骤。",
    source: ["Bash 参考手册", "https://www.gnu.org/software/bash/manual/bash.html"], answer: "--dry-run",
  },
  {
    slug: "lvm", topic: "LVM", objective: "执行 LVM 和文件系统扩容流程，并通过恢复操作诊断挂载失败和磁盘已满问题。",
    content: "扩容前检查 lsblk、pvs、vgs、lvs、findmnt 和 df。使用针对文件系统的流程扩展目标逻辑卷和文件系统，然后验证容量和挂载状态。对于挂载失败或磁盘已满，先捕获错误、保护数据，并使用文档化的恢复或回滚路径，而非修改无关卷。",
    source: ["LVM2 管理员指南", "https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html/configuring_and_managing_logical_volumes/index"], answer: "lvs",
  },
  {
    slug: "ntp", topic: "NTP", objective: "诊断 NTP 同步失败，并验证时间同步已恢复。",
    content: "使用 timedatectl 和已配置的时间客户端状态，例如 chronyc tracking 和 chronyc sources，识别未同步的时钟、不可达的时间源或过大的偏移量。经过范围有限的配置修正后验证同步状态，并保留先前配置以便回滚。",
    source: ["chrony 文档", "https://chrony-project.org/doc/4.6/chrony.html"], answer: "chronyc tracking",
  },
  {
    slug: "dns", topic: "DNS", objective: "诊断 DNS 解析失败，并识别故障解析器、名称或响应证据。",
    content: "检查解析器配置，并使用 dig 或 resolvectl query 区分本地解析器可达性、NXDOMAIN、超时和错误答案等情况。记录查询的名称、解析器端点、响应代码和 TTL；测试后恢复先前的解析器配置。",
    source: ["BIND 9 dig 手册", "https://bind9.readthedocs.io/en/latest/manpages.html#dig-dns-lookup-utility"], answer: "NXDOMAIN",
  },
  {
    slug: "firewall-configuration", topic: "防火墙配置", objective: "诊断防火墙访问失败，并应用最小范围的规则，同时进行验证和回滚。",
    content: "将 firewall-cmd 或 nft list ruleset 与 ss 和有限范围的连接测试结合使用，以定位被阻止的协议、端口及区域或链。仅添加所需的最小范围规则，从已批准的测试端点验证访问，并在回滚时删除规则或恢复保存的规则集。",
    source: ["firewalld 文档", "https://firewalld.org/documentation/"], answer: "firewall-cmd",
  },
  {
    slug: "selinux", topic: "SELinux", objective: "诊断 SELinux 拒绝事件，并应用具有回滚计划的最小权限修复措施。",
    content: "将 AVC 拒绝记录与 audit2why 或 ausearch 关联，并确认预期访问。应用最小权限且范围精确的标签、布尔值或经审查的策略规则，而非禁用强制模式。验证所需访问，记录确切变更，并在验证失败时回滚标签、布尔值或策略模块。",
    source: ["SELinux 用户和管理员指南", "https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/using_selinux/index"], answer: "AVC",
  },
  {
    slug: "apparmor", topic: "AppArmor", objective: "诊断 AppArmor 拒绝事件，并应用具有回滚计划的最小权限配置文件修复措施。",
    content: "检查 journal 或审计拒绝记录，识别配置文件以及被拒绝的路径或能力，并仅更新必要配置文件规则中的最小权限内容。重新加载配置文件，在沙箱中验证预期操作，并通过恢复和重新加载先前配置文件进行回滚。不得以禁用 AppArmor 作为修复措施。",
    source: ["AppArmor 文档", "https://apparmor.net/"], answer: "profile",
  },
  {
    slug: "logrotate", topic: "logrotate", objective: "配置 logrotate，并通过验证和恢复操作诊断日志卷耗尽。",
    content: "配置轮转频率、保留期、压缩、权限和 postrotate 行为。使用 logrotate -d 进行试运行，检查 df 和 inode 可用性以排查日志卷耗尽，并验证服务可以重新打开日志。验证失败时恢复先前的轮转配置。",
    source: ["logrotate 手册", "https://man7.org/linux/man-pages/man8/logrotate.8.html"], answer: "logrotate -d",
  },
  {
    slug: "ulimit", topic: "ulimit", objective: "配置并诊断文件句柄耗尽问题，同时记录限制变更并进行验证。",
    content: "使用 ulimit -n、/proc/<pid>/limits 以及 lsof 或 /proc/<pid>/fd 识别文件句柄耗尽。以最小范围修改相应的 shell、PAM 或 systemd LimitNOFILE 设置，如有必要，仅重启已批准的服务，验证进程限制，并在回滚时恢复记录的设置。",
    source: ["systemd.exec 手册", "https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html#LimitNOFILE="], answer: "LimitNOFILE",
  },
] as const;

/** 每个评估场景都保留明确的恢复步骤。 */
export const linuxRollbackPlans: Readonly<Record<(typeof unitDefinitions)[number]["slug"], string>> = {
  "linux-performance": "移除有限范围的测试负载，并保留记录的基线以供比较。",
  "network-troubleshooting": "停止限定范围的捕获，并移除任何临时测试监听器或路由。",
  "system-parameters": "恢复记录的文件描述符和交换值，然后验证生效设置。",
  systemd: "恢复先前的单元文件，运行 daemon-reload，并验证先前的服务状态。",
  "shell-scripting": "在有限目标列表后停止，并对已变更记录使用记录的撤销步骤。",
  lvm: "不要修改无关卷；恢复先前的挂载配置或遵循文档化的恢复路径。",
  ntp: "恢复先前的时间客户端配置，并确认先前的时间源配置处于活动状态。",
  dns: "恢复先前的解析器配置，并重新查询记录的名称和解析器。",
  "firewall-configuration": "删除临时的最小范围规则或恢复保存的规则集。",
  selinux: "恢复先前的标签、布尔值或经审查的策略模块。",
  apparmor: "恢复并重新加载先前的 AppArmor 配置文件。",
  logrotate: "恢复先前的轮转配置，并验证服务日志重新打开。",
  ulimit: "恢复记录的 shell、PAM 或 LimitNOFILE 设置，并验证进程限制。",
};

const feedback = (topic: string) => ({
  correct: `正确。证据支持 ${topic} 流程。`,
  incorrect: `请复习 ${topic} 流程并识别所需证据。`,
  incomplete: `请提供所需的 ${topic} 答案。`,
  nextLearningAction: `重新阅读 ${topic} 的验证和回滚步骤。`,
});

export const createLinuxOperationsCatalog = (contentVersion: ContentVersionId): Pick<KnowledgeBaseDraft, "units" | "sources" | "questions" | "scenarioIds" | "prerequisiteEdges"> & { readonly scenarios: readonly ScenarioSimulation[] } => {
  const unitId = (slug: string): LearningUnitId => ids.learningUnit(`linux-${slug}`);
  const units = unitDefinitions.map((definition, index) => ({
    id: unitId(definition.slug), topic: definition.topic, objective: definition.objective, learningContent: definition.content,
    sourceIds: [ids.sourceRecord(`linux-source-${definition.slug}`)], contentVersion,
    prerequisiteUnitIds: index === 0 ? [] : [unitId("linux-performance")],
    questionIds: [ids.question(`linux-question-${definition.slug}`)], scenarioIds: [ids.scenario(`linux-scenario-${definition.slug}`)],
    capabilityTags: [definition.slug, "诊断", "验证", "回滚"],
    safetyNotes: ["使用沙箱或已批准的非生产环境。", `回滚计划：${linuxRollbackPlans[definition.slug]}`],
    specialization: "general" as const, domainIds: [linuxDomainId] as const,
  }));
  const sources: SourceRecord[] = unitDefinitions.map((definition) => ({
    id: ids.sourceRecord(`linux-source-${definition.slug}`), title: definition.source[0], url: ids.url(definition.source[1]),
    versionOrPublicationDate: "2025-01", retrievedAt: "2025-02-01T00:00:00.000Z", publisher: "上游文档",
    supportedUnitIds: [unitId(definition.slug)], supportedProjectIds: [], contentVersion,
  }));
  const questions: Question[] = unitDefinitions.map((definition) => ({
    id: ids.question(`linux-question-${definition.slug}`), unitId: unitId(definition.slug), kind: "fill-blank",
    prompt: `对于 ${definition.topic}，请提供安全诊断流程中使用的命令、设置或证据标记。`,
    answerRule: { kind: "fill-blank", blanks: [{ field: "evidence", acceptedAnswers: [definition.answer], normalizeCase: true, normalizeWhitespace: true, synonyms: {} }] },
    feedback: feedback(definition.topic), contentVersion,
  }));
  const scenarios: ScenarioSimulation[] = unitDefinitions.map((definition) => ({
    id: ids.scenario(`linux-scenario-${definition.slug}`), questionId: ids.question(`linux-question-${definition.slug}`), kind: "scenario",
    initialFacts: { environment: "沙箱", symptom: `${definition.topic} 诊断症状`, rollback: linuxRollbackPlans[definition.slug] },
    allowedTurns: 3,
    rubricCriteria: [{ id: ids.rubricCriterion(`linux-evidence-${definition.slug}`), name: "证据", description: "列出相关命令输出或配置证据。", required: true }, { id: ids.rubricCriterion(`linux-safety-${definition.slug}`), name: "安全", description: "包含范围限制、验证和回滚。", required: true }],
    stateSchema: { environment: "string", symptom: "string" }, feedback: feedback(definition.topic), contentVersion,
  }));
  return {
    units, sources, questions, scenarios,
    scenarioIds: scenarios.map((scenario) => scenario.id),
    prerequisiteEdges: units.slice(1).map((unit) => ({ fromUnitId: unitId("linux-performance"), toUnitId: unit.id, rationale: "性能证据是安全进行 Linux 诊断的基础。" })),
  };
};

/** 用于目录导入测试和本地固定装置的完整可发布草稿。 */
export const createLinuxOperationsKnowledgeBaseDraft = (contentVersion = ids.contentVersion("linux-operations-draft")): KnowledgeBaseDraft => {
  const catalog = createLinuxOperationsCatalog(contentVersion);
  return {
    id: ids.knowledgeBase("linux-operations-catalog"), contentVersion,
    domains: [
      { id: linuxDomainId, name: "linux-operations", description: "Linux 诊断与管理。", unitIds: catalog.units.map((unit) => unit.id) },
      ...(["storage-layer", "compute-layer", "component-layer", "stability-assurance", "ai-capability"] as const).map((name) => ({ id: ids.knowledgeDomain(name), name, description: `${name} 是完整知识库的占位领域。`, unitIds: [] })),
    ],
    units: catalog.units, prerequisiteEdges: catalog.prerequisiteEdges, sources: catalog.sources, questions: catalog.questions,
    scenarioIds: catalog.scenarioIds.map((id) => id), projects: [],
  };
};
