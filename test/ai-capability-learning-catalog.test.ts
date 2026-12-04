import {
  aiCapabilityAssessmentFixtures,
  aiCapabilityDomainId,
  aiCapabilityFixtureVersion,
  aiCapabilityLearningDomain,
  aiCapabilityLearningUnits,
  aiCapabilitySourceFixtures,
  aiCapabilityTopics,
  aiCapabilityUnitIds,
} from "../src/catalog/ai-capability-learning-fixtures.js";
import { KnowledgeBasePublisher, knowledgeDomainNames, type KnowledgeBaseDraft } from "../src/domain/index.js";
import { ids } from "../src/domain/identifiers.js";
import { InMemoryKnowledgeBaseRepository } from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const draft: KnowledgeBaseDraft = {
  id: ids.knowledgeBase("ai-capability-fixtures"),
  contentVersion: aiCapabilityFixtureVersion,
  domains: knowledgeDomainNames.map((name) => name === "ai-capability" ? aiCapabilityLearningDomain : {
    id: ids.knowledgeDomain(name), name, description: `${name} fixture domain`, unitIds: [],
  }),
  units: aiCapabilityLearningUnits,
  prerequisiteEdges: [
    { fromUnitId: aiCapabilityUnitIds.requirementToTest, toUnitId: aiCapabilityUnitIds.codeReview },
    { fromUnitId: aiCapabilityUnitIds.requirementToTest, toUnitId: aiCapabilityUnitIds.testing },
    { fromUnitId: aiCapabilityUnitIds.requirementToTest, toUnitId: aiCapabilityUnitIds.documentation },
    { fromUnitId: aiCapabilityUnitIds.requirementToTest, toUnitId: aiCapabilityUnitIds.architectureRisk },
    { fromUnitId: aiCapabilityUnitIds.requirementToTest, toUnitId: aiCapabilityUnitIds.securityRisk },
    { fromUnitId: aiCapabilityUnitIds.requirementToTest, toUnitId: aiCapabilityUnitIds.technicalDebt },
  ],
  sources: aiCapabilitySourceFixtures,
  questions: aiCapabilityAssessmentFixtures,
  scenarioIds: aiCapabilityLearningUnits.flatMap((unit) => unit.scenarioIds),
  projects: [],
};

/** Validates: Requirements 5.2, 5.8, 5.9, 5.10 */
export const aiCapabilityLearningCatalogExamples = async (): Promise<void> => {
  assert(aiCapabilityLearningDomain.id === aiCapabilityDomainId, "AI-capability fixtures classify every unit in the AI-capability domain");
  assert(aiCapabilityLearningUnits.length === aiCapabilityTopics.length, "AI-capability catalog contains exactly the required finite topic set");
  for (const topic of aiCapabilityTopics) {
    assert(aiCapabilityLearningUnits.filter((unit) => unit.topic === topic).length === 1, `AI-capability catalog retains exactly one ${topic} unit`);
  }

  const questionUnitIds = new Set(aiCapabilityAssessmentFixtures.map((question) => question.unitId));
  assert(aiCapabilityLearningUnits.every((unit) => questionUnitIds.has(unit.id) && unit.scenarioIds.length > 0), "each AI-capability unit has assessment fixtures");
  assert(aiCapabilityLearningUnits.every((unit) => unit.sourceIds.length > 0 && unit.sourceIds.every((sourceId) => aiCapabilitySourceFixtures.some((source) => source.id === sourceId && source.supportedUnitIds.includes(unit.id)))), "every AI-capability unit has reciprocal supporting source links");

  const requiredWorkflowTags = ["requirements", "generation", "code-review", "testing", "human-review", "reviewed-code", "reviewed-tests"];
  const workflow = aiCapabilityLearningUnits.find((unit) => unit.id === aiCapabilityUnitIds.requirementToTest);
  assert(!!workflow && requiredWorkflowTags.every((tag) => workflow.capabilityTags.includes(tag)), "requirement-to-test workflow covers reviewed AI-assisted generation, review, and testing");

  const codeReview = aiCapabilityLearningUnits.find((unit) => unit.id === aiCapabilityUnitIds.codeReview);
  const testing = aiCapabilityLearningUnits.find((unit) => unit.id === aiCapabilityUnitIds.testing);
  const documentation = aiCapabilityLearningUnits.find((unit) => unit.id === aiCapabilityUnitIds.documentation);
  assert(!!codeReview && codeReview.capabilityTags.includes("human-review") && codeReview.capabilityTags.includes("reviewed-code"), "AI-assisted code review requires human review of code");
  assert(!!testing && testing.capabilityTags.includes("human-review") && testing.capabilityTags.includes("reviewed-tests"), "AI-assisted test generation requires human review of tests");
  assert(!!documentation && documentation.capabilityTags.includes("human-review") && documentation.capabilityTags.includes("reviewed-documentation"), "AI-assisted documentation generation requires human review of documentation");

  for (const unitId of [aiCapabilityUnitIds.architectureRisk, aiCapabilityUnitIds.securityRisk, aiCapabilityUnitIds.technicalDebt]) {
    const unit = aiCapabilityLearningUnits.find((candidate) => candidate.id === unitId);
    assert(!!unit && unit.capabilityTags.includes("risk-record") && unit.capabilityTags.includes("human-review"), `${unitId} records a human-reviewed risk finding`);
  }

  const publisher = new KnowledgeBasePublisher({
    repository: new InMemoryKnowledgeBaseRepository(),
    clock: { now: () => ids.timestamp("2025-02-21T00:00:00.000Z") },
    idGenerator: { next: () => "ai-capability-catalog-v1" },
  });
  const published = await publisher.publish(draft);
  assert(published.ok, "AI-capability fixtures validate and publish");
};

void aiCapabilityLearningCatalogExamples();
