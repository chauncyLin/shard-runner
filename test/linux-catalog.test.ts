import { createLinuxOperationsCatalog, createLinuxOperationsKnowledgeBaseDraft, linuxOperationsTopics, linuxRollbackPlans } from "../src/domain/linux-catalog.js";
import { KnowledgeBasePublisher, validateKnowledgeBaseDraft } from "../src/domain/governance.js";
import { ids } from "../src/domain/identifiers.js";
import { InMemoryKnowledgeBaseRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const catalog = createLinuxOperationsCatalog(ids.contentVersion("linux-fixture-v1"));
const topics = catalog.units.map((unit) => unit.topic);

assert(topics.length === linuxOperationsTopics.length, "the Linux catalog contains exactly thirteen required units");
assert(new Set(topics).size === linuxOperationsTopics.length, "the Linux catalog contains no duplicate topics");
assert(linuxOperationsTopics.every((topic) => topics.includes(topic)), "the Linux catalog contains the exact required finite topic set");
assert(catalog.units.every((unit) => unit.sourceIds.length > 0 && unit.questionIds.length === 1 && unit.scenarioIds.length === 1), "every Linux unit is source-linked and assessment-ready");
assert(catalog.questions.every((question) => question.contentVersion === ids.contentVersion("linux-fixture-v1") && catalog.units.some((unit) => unit.id === question.unitId && unit.questionIds.includes(question.id))), "every assessment question is version-compatible and linked to its unit");
assert(catalog.scenarios.every((scenario) => scenario.contentVersion === ids.contentVersion("linux-fixture-v1") && catalog.units.some((unit) => unit.scenarioIds.includes(scenario.id) && unit.questionIds.includes(scenario.questionId))), "every scenario is version-compatible and references its unit assessment");
assert(catalog.sources.every((source) => source.contentVersion === ids.contentVersion("linux-fixture-v1") && source.supportedUnitIds.length === 1), "every source fixture is version-compatible and linked to its unit");
assert(catalog.scenarios.every((scenario) => scenario.rubricCriteria.length === 2 && scenario.initialFacts.environment === "sandbox"), "every Linux scenario requires evidence and safety in a sandbox");
assert(catalog.units.every((unit) => unit.safetyNotes.some((note) => note.startsWith("Rollback plan: "))), "every Linux unit retains an explicit rollback plan");
assert(catalog.scenarios.every((scenario) => {
  const rollback = scenario.initialFacts.rollback;
  return typeof rollback === "string" && Object.values(linuxRollbackPlans).includes(rollback);
}), "every Linux scenario exposes a documented rollback plan");

const contentFor = (topic: string): string => catalog.units.find((unit) => unit.topic === topic)?.learningContent ?? "";
const materialFor = (topic: string): string => {
  const unit = catalog.units.find((candidate) => candidate.topic === topic);
  return `${unit?.objective ?? ""} ${unit?.learningContent ?? ""}`.toLowerCase();
};
assert(["top", "vmstat", "iostat", "sar"].every((command) => contentFor("Linux performance").includes(command)), "performance covers CPU, memory, and disk-I/O evidence commands");
assert(["ss", "netstat", "tcpdump"].every((command) => contentFor("network troubleshooting").includes(command)), "network troubleshooting covers endpoint and packet diagnosis commands");
assert(contentFor("system parameters").includes("rollback") && contentFor("system parameters").includes("swap"), "system parameters includes verification and restoration");
assert(["ExecStart", "restart", "dependency"].every((term) => contentFor("systemd").includes(term)), "systemd covers startup, restart, and dependency failures");
assert(contentFor("shell scripting").includes("--dry-run") && contentFor("shell scripting").includes("bounded target"), "scripting requires dry-run or bounded-target verification");
assert(contentFor("LVM").includes("mount failure") && contentFor("LVM").includes("full disk"), "LVM covers recovery from mount and capacity symptoms");
assert(["NTP", "DNS", "firewall configuration"].every((topic) => materialFor(topic).includes("diagnos")), "NTP, DNS, and firewall units include diagnostics");
assert(contentFor("SELinux").includes("least-privilege") && contentFor("AppArmor").includes("least-privilege"), "MAC units require least-privilege remediation and rollback");
assert(contentFor("logrotate").includes("exhaustion") && contentFor("ulimit").includes("file-handle exhaustion"), "logrotate and ulimit cover log-volume and file-handle exhaustion");

const draft = createLinuxOperationsKnowledgeBaseDraft();
const validation = validateKnowledgeBaseDraft(draft);
assert(validation.ok, "Linux catalog fixture must satisfy publication validation");

const publishFixture = async (): Promise<void> => {
  const repository = new InMemoryKnowledgeBaseRepository();
  const publisher = new KnowledgeBasePublisher({
    repository,
    clock: { now: () => ids.timestamp("2025-02-01T00:00:00.000Z") },
    idGenerator: { next: () => "linux-catalog-v1" },
  });
  const published = await publisher.publish(draft);
  assert(published.ok, "the source-linked Linux catalog draft publishes successfully");
};
void publishFixture();
