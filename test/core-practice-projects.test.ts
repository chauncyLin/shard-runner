import {
  createCorePracticeProjectDraft,
  createCorePracticeProjects,
  practiceProjectIds,
  withProjectSourceAssociations,
} from "../src/catalog/practice-project-fixtures.js";
import { KnowledgeBasePublisher } from "../src/domain/governance.js";
import { ids } from "../src/domain/identifiers.js";
import { InMemoryKnowledgeBaseRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

export const corePracticeProjectExamples = async (): Promise<void> => {
  const draft = createCorePracticeProjectDraft();
  const projects = createCorePracticeProjects();
  const expectedTitles = [
    "Linux fault-troubleshooting exercise",
    "HDFS, Paimon, and Alluxio storage governance",
    "Spark and Flink compute tuning",
  ];

  assert(projects.length === expectedTitles.length, "the fixture defines exactly the requested core practice projects");
  assert(expectedTitles.every((title) => projects.some((project) => project.title === title)), "each project retains its required exact title");
  assert(projects.every((project) => project.referencedUnitIds.length > 0 && project.referencedQuestionIds.length > 0 && project.referencedSourceIds.length > 0), "every project links learning units, questions, and sources");
  assert((projects.find((project) => project.id === practiceProjectIds.linuxFaultTroubleshooting)?.referencedScenarioIds.length ?? 0) > 0, "Linux project links its assessment scenarios");
  assert((projects.find((project) => project.id === practiceProjectIds.computeTuning)?.referencedScenarioIds.length ?? 0) > 0, "compute project links its assessment scenarios");

  const linux = projects.find((project) => project.id === practiceProjectIds.linuxFaultTroubleshooting)!;
  assert(linux.requiredArtifactTypes.includes("diagnosis-report") && linux.requiredArtifactTypes.includes("command-record"), "Linux project requires diagnosis and command artifacts");
  assert(linux.verificationCriteria.some((criterion) => /Command evidence/.test(criterion)) && linux.verificationCriteria.some((criterion) => /restoration/.test(criterion)), "Linux project verifies evidence and restored service behavior");
  assert(linux.safetyRequirements.some((requirement) => /non-production/.test(requirement)) && linux.rollbackRequirements.length > 0, "Linux project has sandbox safety and rollback requirements");

  const storage = projects.find((project) => project.id === practiceProjectIds.storageGovernance)!;
  assert((["diagnosis-report", "change-record", "metric-comparison"] as const).every((type) => storage.requiredArtifactTypes.includes(type)), "storage project requires diagnosis, change, and metric-comparison artifacts");
  assert(storage.verificationCriteria.some((criterion) => /Block health|capacity/.test(criterion)) && storage.verificationCriteria.some((criterion) => /latency|QPS|optimization benefit/.test(criterion)), "storage project verifies storage health and measured baseline benefit");
  assert(storage.safetyRequirements.some((requirement) => /snapshot or operational baseline/.test(requirement)) && storage.rollbackRequirements.length > 0, "storage project captures a baseline and documents reversal");

  const compute = projects.find((project) => project.id === practiceProjectIds.computeTuning)!;
  assert((["diagnosis-report", "configuration-record", "metric-comparison"] as const).every((type) => compute.requiredArtifactTypes.includes(type)), "compute project requires diagnosis, configuration, and metric-comparison artifacts");
  assert(compute.verificationCriteria.some((criterion) => /Job success, duration, resource utilization, or queue time/.test(criterion)) && compute.verificationCriteria.some((criterion) => /Exactly-once/.test(criterion)), "compute project verifies workload metrics and exactly-once evidence");
  assert(compute.safetyRequirements.some((requirement) => /test dataset or sandbox/.test(requirement)) && compute.rollbackRequirements.some((requirement) => /Revert/.test(requirement)), "compute project has sandbox safety and configuration rollback requirements");

  const sources = withProjectSourceAssociations(draft.sources, projects);
  for (const project of projects) {
    assert(project.referencedUnitIds.every((id) => draft.units.some((unit) => unit.id === id)), `${project.title} references draft units`);
    assert(project.referencedQuestionIds.every((id) => draft.questions.some((question) => question.id === id)), `${project.title} references draft questions`);
    assert(project.referencedScenarioIds.every((id) => draft.scenarioIds.includes(id)), `${project.title} references draft scenarios`);
    assert(project.referencedSourceIds.every((id) => sources.some((source) => source.id === id && source.supportedProjectIds.includes(project.id))), `${project.title} has reciprocal source links`);
  }

  const publisher = new KnowledgeBasePublisher({
    repository: new InMemoryKnowledgeBaseRepository(),
    clock: { now: () => ids.timestamp("2025-03-01T00:00:00.000Z") },
    idGenerator: { next: () => "core-project-catalog-v1" },
  });
  const published = await publisher.publish(draft);
  assert(published.ok, "the source-linked core project draft publishes successfully");
};

void corePracticeProjectExamples();
