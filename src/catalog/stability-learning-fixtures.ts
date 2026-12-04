import type { KnowledgeDomain, LearningUnit } from "../domain/content.js";
import { ids, type LearningUnitId, type SourceRecordId } from "../domain/identifiers.js";
import type { Question } from "../domain/question.js";
import type { SourceRecord } from "../domain/source.js";

/**
 * Published-content-ready stability-assurance fixtures. Every investigation
 * uses synthetic evidence and ends by observing stable operation.
 */
export const stabilityDomainId = ids.knowledgeDomain("stability-assurance");
export const stabilityFixtureVersion = ids.contentVersion("stability-fixture-draft");

const unitId = (name: string): LearningUnitId => ids.learningUnit(`stability-${name}`);
const questionId = (name: string) => ids.question(`stability-${name}-assessment`);
const scenarioId = (name: string) => ids.scenario(`stability-${name}-scenario`);

export const stabilityTopics = ["ELK", "Prometheus", "Grafana", "Zabbix", "alerting", "fault localization"] as const;

export const stabilityUnitIds = {
  elk: unitId("elk"),
  prometheus: unitId("prometheus"),
  grafana: unitId("grafana"),
  zabbix: unitId("zabbix"),
  alerting: unitId("alerting"),
  faultLocalization: unitId("fault-localization"),
} as const;

const sourceIds = {
  elastic: ids.sourceRecord("elastic-observability-documentation"),
  prometheus: ids.sourceRecord("prometheus-documentation"),
  grafana: ids.sourceRecord("grafana-documentation"),
  zabbix: ids.sourceRecord("zabbix-documentation"),
  alertmanager: ids.sourceRecord("prometheus-alertmanager-documentation"),
  sre: ids.sourceRecord("google-sre-workbook"),
} as const satisfies Record<string, SourceRecordId>;

const feedback = (nextLearningAction: string) => ({
  correct: "Correct. Preserve the evidence and stable-operation result in the investigation record.",
  incorrect: "Review the unit's bounded evidence path before changing monitoring or routing configuration.",
  incomplete: "Select an answer before submitting the assessment.",
  nextLearningAction,
});

const multipleChoice = (
  name: string,
  unit: LearningUnitId,
  prompt: string,
  options: readonly string[],
  correctOption: string,
): Question => ({
  id: questionId(name),
  unitId: unit,
  kind: "multiple-choice",
  prompt,
  options: options.map((text, index) => ({ id: `${name}-${index + 1}`, text })),
  answerRule: { kind: "multiple-choice", correctOptionIds: [`${name}-${options.indexOf(correctOption) + 1}`], selectionMode: "exact-set" },
  feedback: feedback(`Revisit ${unit} and repeat its synthetic, bounded verification.`),
  contentVersion: stabilityFixtureVersion,
});

export const stabilityAssessmentFixtures: readonly Question[] = [
  multipleChoice("elk-correlation", stabilityUnitIds.elk, "Which bounded ELK workflow supports operational troubleshooting?", ["Collect structured logs, search by service and time window, then correlate matching events", "Delete the log index", "Restart every service"], "Collect structured logs, search by service and time window, then correlate matching events"),
  multipleChoice("prometheus-interpretation", stabilityUnitIds.prometheus, "Which evidence best supports interpretation of a synthetic latency symptom?", ["A Prometheus metric with its rate, labels, and time range", "Only a dashboard color", "An unrelated host name"], "A Prometheus metric with its rate, labels, and time range"),
  multipleChoice("grafana-visualization", stabilityUnitIds.grafana, "What should a Grafana panel show before a learner declares recovery?", ["The relevant metric trend and a stable observation window", "Only the current timestamp", "A production credential"], "The relevant metric trend and a stable observation window"),
  multipleChoice("zabbix-monitoring", stabilityUnitIds.zabbix, "Which Zabbix outcome demonstrates useful monitoring?", ["A monitored metric is interpreted against its threshold and recent history", "A host is removed", "An alert is silently disabled"], "A monitored metric is interpreted against its threshold and recent history"),
  multipleChoice("alert-lifecycle", stabilityUnitIds.alerting, "Which sequence verifies an alert lifecycle in a sandbox?", ["Baseline rule fires, route delivers a notification, acknowledgement and resolution are recorded", "Create a rule and skip delivery", "Send unrestricted notifications"], "Baseline rule fires, route delivers a notification, acknowledgement and resolution are recorded"),
  multipleChoice("fault-localization", stabilityUnitIds.faultLocalization, "What must complete a safe synthetic fault investigation?", ["Correlate permitted evidence, document the bounded finding, and verify stable operation", "Change every configuration value", "Close the alert without evidence"], "Correlate permitted evidence, document the bounded finding, and verify stable operation"),
];

export const stabilityLearningUnits: readonly LearningUnit[] = [
  { id: stabilityUnitIds.elk, topic: "ELK", objective: "Collect, search, and correlate synthetic operational logs to troubleshoot a bounded service symptom.", learningContent: "Collect structured synthetic logs, search a defined service and time window, correlate request identifiers, and document the resulting troubleshooting evidence.", sourceIds: [sourceIds.elastic], contentVersion: stabilityFixtureVersion, prerequisiteUnitIds: [], questionIds: [questionId("elk-correlation")], scenarioIds: [scenarioId("elk-correlation")], capabilityTags: ["ELK", "log-collection", "search", "correlation", "operational-troubleshooting"], safetyNotes: ["Use synthetic logs and an isolated index.", "Do not delete or modify production log data."], specialization: "general", domainIds: [stabilityDomainId] },
  { id: stabilityUnitIds.prometheus, topic: "Prometheus", objective: "Collect and interpret Prometheus metrics for a bounded operational symptom.", learningContent: "Inspect synthetic scrape health, metric labels, rates, and time ranges, then interpret the metric against a documented baseline before a safe remediation decision.", sourceIds: [sourceIds.prometheus], contentVersion: stabilityFixtureVersion, prerequisiteUnitIds: [], questionIds: [questionId("prometheus-interpretation")], scenarioIds: [scenarioId("prometheus-interpretation")], capabilityTags: ["Prometheus", "metric-collection", "metric-interpretation", "baseline"], safetyNotes: ["Query only synthetic targets.", "Do not alter production scrape configuration."], specialization: "general", domainIds: [stabilityDomainId] },
  { id: stabilityUnitIds.grafana, topic: "Grafana", objective: "Visualize monitored metrics and interpret trends before verifying recovery.", learningContent: "Create a sandbox dashboard that displays latency, errors, and saturation across the same time range; interpret trend changes and retain a stable-operation observation window.", sourceIds: [sourceIds.grafana], contentVersion: stabilityFixtureVersion, prerequisiteUnitIds: [stabilityUnitIds.prometheus], questionIds: [questionId("grafana-visualization")], scenarioIds: [scenarioId("grafana-visualization")], capabilityTags: ["Grafana", "visualization", "metric-interpretation", "stable-operation-verification"], safetyNotes: ["Use a sandbox dashboard and synthetic data source.", "Export no production data."], specialization: "general", domainIds: [stabilityDomainId] },
  { id: stabilityUnitIds.zabbix, topic: "Zabbix", objective: "Configure and interpret Zabbix monitoring for a synthetic service condition.", learningContent: "Observe a test host metric, interpret its threshold and recent trend, and record the monitored condition and stable recovery result.", sourceIds: [sourceIds.zabbix], contentVersion: stabilityFixtureVersion, prerequisiteUnitIds: [], questionIds: [questionId("zabbix-monitoring")], scenarioIds: [scenarioId("zabbix-monitoring")], capabilityTags: ["Zabbix", "monitoring", "metric-interpretation", "threshold", "stable-operation-verification"], safetyNotes: ["Use an approved test host.", "Do not disable production triggers."], specialization: "general", domainIds: [stabilityDomainId] },
  { id: stabilityUnitIds.alerting, topic: "alerting", objective: "Define baseline alert rules, route notifications, and verify a complete alert lifecycle.", learningContent: "Create a synthetic baseline rule, route it through a rate-limited test receiver, verify firing and delivery, then record acknowledgement, resolution, and return to stable operation.", sourceIds: [sourceIds.alertmanager, sourceIds.prometheus], contentVersion: stabilityFixtureVersion, prerequisiteUnitIds: [stabilityUnitIds.prometheus], questionIds: [questionId("alert-lifecycle")], scenarioIds: [scenarioId("alert-lifecycle")], capabilityTags: ["alerting", "baseline-alert-rule", "routing", "notification-delivery", "alert-lifecycle", "stable-operation-verification"], safetyNotes: ["Use a test receiver with rate-limited notifications.", "Remove synthetic rules and restore test routing after verification."], specialization: "general", domainIds: [stabilityDomainId] },
  { id: stabilityUnitIds.faultLocalization, topic: "fault localization", objective: "Safely localize a synthetic fault using named evidence and verify stable operation after the bounded investigation.", learningContent: "Correlate metrics, logs, traces, alerts, configuration records, or operating-system events that are explicitly permitted for the exercise. Document the finding, avoid unapproved changes, and observe stable operation for the stated verification window.", sourceIds: [sourceIds.sre, sourceIds.prometheus, sourceIds.elastic], contentVersion: stabilityFixtureVersion, prerequisiteUnitIds: [stabilityUnitIds.elk, stabilityUnitIds.prometheus, stabilityUnitIds.alerting], questionIds: [questionId("fault-localization")], scenarioIds: [scenarioId("fault-localization")], capabilityTags: ["fault-localization", "safe-fault-investigation", "evidence-correlation", "stable-operation-verification"], safetyNotes: ["Investigate only synthetic faults in an approved non-production environment.", "Record evidence before any change and restore the test environment after verification."], specialization: "fault-localization", evidenceTypes: ["metric", "log", "trace", "alert", "configuration-record"], domainIds: [stabilityDomainId] },
];

export const stabilitySourceFixtures: readonly SourceRecord[] = [
  { id: sourceIds.elastic, title: "Elastic Observability Documentation", publisher: "Elastic", url: ids.url("https://www.elastic.co/guide/en/observability/current/index.html"), versionOrPublicationDate: "Elastic Observability documentation", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [stabilityUnitIds.elk, stabilityUnitIds.faultLocalization], supportedProjectIds: [], contentVersion: stabilityFixtureVersion },
  { id: sourceIds.prometheus, title: "Prometheus Documentation", publisher: "Prometheus Authors", url: ids.url("https://prometheus.io/docs/"), versionOrPublicationDate: "Prometheus documentation", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [stabilityUnitIds.prometheus, stabilityUnitIds.alerting, stabilityUnitIds.faultLocalization], supportedProjectIds: [], contentVersion: stabilityFixtureVersion },
  { id: sourceIds.grafana, title: "Grafana Documentation", publisher: "Grafana Labs", url: ids.url("https://grafana.com/docs/grafana/latest/"), versionOrPublicationDate: "Grafana documentation", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [stabilityUnitIds.grafana], supportedProjectIds: [], contentVersion: stabilityFixtureVersion },
  { id: sourceIds.zabbix, title: "Zabbix Documentation", publisher: "Zabbix", url: ids.url("https://www.zabbix.com/documentation/current/en/manual"), versionOrPublicationDate: "Zabbix current documentation", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [stabilityUnitIds.zabbix], supportedProjectIds: [], contentVersion: stabilityFixtureVersion },
  { id: sourceIds.alertmanager, title: "Prometheus Alertmanager Documentation", publisher: "Prometheus Authors", url: ids.url("https://prometheus.io/docs/alerting/latest/alertmanager/"), versionOrPublicationDate: "Alertmanager documentation", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [stabilityUnitIds.alerting], supportedProjectIds: [], contentVersion: stabilityFixtureVersion },
  { id: sourceIds.sre, title: "The Site Reliability Workbook", publisher: "Google", url: ids.url("https://sre.google/workbook/monitoring/"), versionOrPublicationDate: "SRE Workbook monitoring chapter", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [stabilityUnitIds.faultLocalization], supportedProjectIds: [], contentVersion: stabilityFixtureVersion },
];

export const stabilityLearningDomain: KnowledgeDomain = {
  id: stabilityDomainId,
  name: "stability-assurance",
  description: "Source-linked observability, alerting, and safe fault-localization learning units.",
  unitIds: stabilityLearningUnits.map((unit) => unit.id),
};
