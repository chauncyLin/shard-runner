import {
  componentCatalogContentVersion,
  componentLayerSources,
  componentLayerUnits,
} from "../domain/component-catalog.js";
import { ids, type PracticeProjectId } from "../domain/identifiers.js";
import type { PracticeProject } from "../domain/project.js";
import type { SourceRecord } from "../domain/source.js";
import { stabilityAssessmentFixtures, stabilityFixtureVersion, stabilityLearningUnits, stabilitySourceFixtures } from "./stability-learning-fixtures.js";
import { aiCapabilityAssessmentFixtures, aiCapabilityFixtureVersion, aiCapabilityLearningUnits, aiCapabilitySourceFixtures } from "./ai-capability-learning-fixtures.js";

const projectId = (name: string): PracticeProjectId => ids.practiceProject(`practice-project-${name}`);

export const advancedPracticeProjectIds = {
  componentRecovery: projectId("component-fault-recovery-and-upgrade-rollback"),
  observabilityClosedLoop: projectId("observability-and-alerting-closed-loop"),
  aiDeliveryReview: projectId("ai-assisted-delivery-review"),
} as const;

const sourceLinksFor = (sources: readonly SourceRecord[], project: PracticeProjectId): readonly SourceRecord[] =>
  sources.map((source) => ({ ...source, supportedProjectIds: [project] }));

export const componentPracticeProjectSources = sourceLinksFor(componentLayerSources, advancedPracticeProjectIds.componentRecovery);
export const observabilityPracticeProjectSources = sourceLinksFor(stabilitySourceFixtures, advancedPracticeProjectIds.observabilityClosedLoop);
export const aiDeliveryPracticeProjectSources = sourceLinksFor(aiCapabilitySourceFixtures, advancedPracticeProjectIds.aiDeliveryReview);

export const componentFaultRecoveryAndUpgradeRollback: PracticeProject = {
  id: advancedPracticeProjectIds.componentRecovery,
  title: "Component fault recovery and upgrade rollback",
  referencedUnitIds: componentLayerUnits.map((unit) => unit.id),
  referencedQuestionIds: [],
  referencedScenarioIds: [],
  referencedSourceIds: componentPracticeProjectSources.map((source) => source.id),
  objective: "Diagnose a component fault or perform a scoped version or parameter change for Trino, Kafka, ClickHouse, Doris, Elasticsearch, MySQL, PostgreSQL, Redis, or Nebula Graph.",
  inputEnvironmentOrSymptom: "An approved non-production component environment with a synthetic health, replication, cluster-status, latency, or query-validation symptom.",
  requiredArtifactTypes: ["diagnosis-report", "change-record", "verification-result", "rollback-record"],
  verificationCriteria: ["Component health and availability are restored or remain healthy.", "Replication or cluster status is verified for the selected component.", "Request latency and representative data or query results are validated against the bounded baseline."],
  safetyRequirements: ["Use an approved non-production target and explicit component scope.", "Capture a health baseline and backup or snapshot where applicable before any change.", "Do not use production credentials, data, or unbounded rollout targets."],
  rollbackRequirements: ["Document a version or parameter reversal plan before execution.", "Record the rollback result and restored component health when verification fails."],
  contentVersion: componentCatalogContentVersion(),
};

export const observabilityAndAlertingClosedLoop: PracticeProject = {
  id: advancedPracticeProjectIds.observabilityClosedLoop,
  title: "Observability and alerting closed loop",
  referencedUnitIds: stabilityLearningUnits.map((unit) => unit.id),
  referencedQuestionIds: stabilityAssessmentFixtures.map((question) => question.id),
  referencedScenarioIds: stabilityLearningUnits.flatMap((unit) => unit.scenarioIds),
  referencedSourceIds: observabilityPracticeProjectSources.map((source) => source.id),
  objective: "Detect, investigate, alert on, and validate recovery from one operational fault with ELK, Prometheus, Grafana, or Zabbix.",
  inputEnvironmentOrSymptom: "A synthetic operational fault in an approved non-production observability environment with bounded logs, metrics, traces, alerts, or configuration evidence.",
  requiredArtifactTypes: ["evidence-correlation-record", "alert-rule", "alert-delivery-result", "root-cause-record"],
  verificationCriteria: ["The evidence-correlation record connects the declared fault symptom to supporting evidence.", "The alert rule fires and its rate-limited test notification is delivered.", "The root-cause record and stable-operation observation are completed after recovery."],
  safetyRequirements: ["Inject synthetic faults only in an approved non-production environment.", "Use a rate-limited test receiver and synthetic observability data.", "Do not alter production alert routing or monitoring configuration."],
  rollbackRequirements: ["Remove the test alert rule and restore test routing after verification.", "Record restoration of the synthetic environment and notification path."],
  contentVersion: stabilityFixtureVersion,
};

export const aiAssistedDeliveryReview: PracticeProject = {
  id: advancedPracticeProjectIds.aiDeliveryReview,
  title: "AI-assisted delivery review",
  referencedUnitIds: aiCapabilityLearningUnits.map((unit) => unit.id),
  referencedQuestionIds: aiCapabilityAssessmentFixtures.map((question) => question.id),
  referencedScenarioIds: aiCapabilityLearningUnits.flatMap((unit) => unit.scenarioIds),
  referencedSourceIds: aiDeliveryPracticeProjectSources.map((source) => source.id),
  objective: "Progress one requirement through AI-assisted generation, human review, testing, and documentation while identifying architecture problems, security risks, and technical debt.",
  inputEnvironmentOrSymptom: "A synthetic requirement and delivery artifact in an isolated repository with no production data, targets, or credentials.",
  requiredArtifactTypes: ["code", "tests", "documentation", "risk-record"],
  verificationCriteria: ["A human reviewer records completion of code, test, and documentation review.", "Architecture problems, security risks, and technical debt are each recorded with evidence and a follow-up action.", "Reviewed tests execute against the isolated delivery artifact."],
  safetyRequirements: ["Use an isolated repository and synthetic delivery artifacts only.", "Do not include secrets, credentials, production data, or production identifiers in AI prompts.", "Require human review before accepting generated code, tests, documentation, or risk decisions."],
  rollbackRequirements: ["Use version control to revert generated changes when verification or human review fails.", "Record the revert result and retain the original reviewed evidence."],
  contentVersion: aiCapabilityFixtureVersion,
};

/** The complete open-source component, observability, and AI practice-project catalog. */
export const componentStabilityAndAiPracticeProjects: readonly PracticeProject[] = [
  componentFaultRecoveryAndUpgradeRollback,
  observabilityAndAlertingClosedLoop,
  aiAssistedDeliveryReview,
];

export const advancedPracticeProjects = componentStabilityAndAiPracticeProjects;
