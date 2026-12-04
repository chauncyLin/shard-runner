import {
  aiAssistedDeliveryReview,
  aiDeliveryPracticeProjectSources,
  componentFaultRecoveryAndUpgradeRollback,
  componentPracticeProjectSources,
  componentStabilityAndAiPracticeProjects,
  observabilityAndAlertingClosedLoop,
  observabilityPracticeProjectSources,
  advancedPracticeProjectIds,
} from "../src/catalog/advanced-practice-project-fixtures.js";
import { aiCapabilityAssessmentFixtures, aiCapabilityLearningUnits } from "../src/catalog/ai-capability-learning-fixtures.js";
import { componentLayerUnits } from "../src/domain/component-catalog.js";
import { validatePracticeProject } from "../src/domain/validation.js";
import { stabilityAssessmentFixtures, stabilityLearningUnits } from "../src/catalog/stability-learning-fixtures.js";
import type { LearningUnit } from "../src/domain/content.js";
import type { PracticeProject } from "../src/domain/project.js";
import type { Question } from "../src/domain/question.js";
import type { SourceRecord } from "../src/domain/source.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const assertReferences = (
  project: PracticeProject,
  units: readonly LearningUnit[],
  questions: readonly Question[],
  sources: readonly SourceRecord[],
): void => {
  assert(project.referencedUnitIds.length > 0 && project.referencedUnitIds.every((id) => units.some((unit) => unit.id === id)), `${project.title} references existing learning units`);
  assert(project.referencedQuestionIds.every((id) => questions.some((question) => question.id === id)), `${project.title} references existing questions`);
  assert(project.referencedScenarioIds.every((id) => units.some((unit) => unit.scenarioIds.includes(id))), `${project.title} references existing scenarios`);
  assert(project.referencedSourceIds.length > 0 && project.referencedSourceIds.every((id) => sources.some((source) => source.id === id && source.supportedProjectIds.includes(project.id))), `${project.title} has reciprocal source-linked references`);
};

/** Validates the open-source component, observability, and AI practice projects. */
export const componentStabilityAndAiPracticeProjectExamples = (): void => {
  assert(componentStabilityAndAiPracticeProjects.length === 3, "the three open-source practice projects are retained");
  for (const project of componentStabilityAndAiPracticeProjects) assert(validatePracticeProject(project).ok, `${project.title} satisfies required project fields`);

  assert(componentFaultRecoveryAndUpgradeRollback.id === advancedPracticeProjectIds.componentRecovery, "component project has its stable identifier");
  assert(componentFaultRecoveryAndUpgradeRollback.requiredArtifactTypes.includes("diagnosis-report") && componentFaultRecoveryAndUpgradeRollback.requiredArtifactTypes.includes("change-record") && componentFaultRecoveryAndUpgradeRollback.requiredArtifactTypes.includes("verification-result") && componentFaultRecoveryAndUpgradeRollback.requiredArtifactTypes.includes("rollback-record"), "component project requires diagnosis, change, verification, and rollback artifacts");
  assertReferences(componentFaultRecoveryAndUpgradeRollback, componentLayerUnits, [], componentPracticeProjectSources);

  assert(observabilityAndAlertingClosedLoop.id === advancedPracticeProjectIds.observabilityClosedLoop, "observability project has its stable identifier");
  assert(observabilityAndAlertingClosedLoop.safetyRequirements.join(" ").includes("rate-limited"), "observability project uses rate-limited alert delivery");
  assertReferences(observabilityAndAlertingClosedLoop, stabilityLearningUnits, stabilityAssessmentFixtures, observabilityPracticeProjectSources);

  assert(aiAssistedDeliveryReview.id === advancedPracticeProjectIds.aiDeliveryReview, "AI delivery project has its stable identifier");
  assert(aiAssistedDeliveryReview.safetyRequirements.join(" ").includes("secrets"), "AI delivery project protects prompts");
  assertReferences(aiAssistedDeliveryReview, aiCapabilityLearningUnits, aiCapabilityAssessmentFixtures, aiDeliveryPracticeProjectSources);
};

componentStabilityAndAiPracticeProjectExamples();
