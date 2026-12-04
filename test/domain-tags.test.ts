import type { AlluxioLearningUnit, FaultLocalizationLearningUnit } from "../src/domain/content.js";
import { ids } from "../src/domain/identifiers.js";

const domainId = ids.knowledgeDomain("storage");
const version = ids.contentVersion("v1");

const validAlluxio: AlluxioLearningUnit = {
  id: ids.learningUnit("alluxio"),
  topic: "Alluxio cache",
  objective: "Explain cache behavior",
  learningContent: "content",
  sourceIds: [ids.sourceRecord("source")],
  contentVersion: version,
  prerequisiteUnitIds: [],
  questionIds: [],
  scenarioIds: [],
  capabilityTags: [],
  safetyNotes: [],
  specialization: "alluxio",
  domainIds: [domainId],
  alluxioClassification: "storage-and-compute",
};
void validAlluxio;

// @ts-expect-error Alluxio units only accept the closed classification union.
const invalidAlluxio: AlluxioLearningUnit = { ...validAlluxio, alluxioClassification: "network" };
void invalidAlluxio;

// @ts-expect-error Fault-localization records reject evidence types outside the closed union.
const invalidFault: FaultLocalizationLearningUnit = { ...validAlluxio, specialization: "fault-localization", evidenceTypes: ["packet"] };
void invalidFault;
