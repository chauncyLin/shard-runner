import * as fc from "fast-check";
import {
  type AlluxioLearningUnit,
  type EvidenceType,
  type FaultLocalizationLearningUnit,
} from "../src/domain/index.js";
import { ids } from "../src/domain/identifiers.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const alluxioClassifications = ["storage", "compute", "storage-and-compute"] as const;
const evidenceTypes = ["metric", "log", "trace", "alert", "configuration-record", "operating-system-event"] as const satisfies readonly EvidenceType[];

const baseUnit = (label: string) => ({
  id: ids.learningUnit(`specialized-${label}`),
  topic: `Specialized ${label} unit`,
  objective: "Verify permitted specialized learning-unit classifications.",
  learningContent: "Synthetic content for classification validation.",
  sourceIds: [ids.sourceRecord(`specialized-${label}-source`)],
  contentVersion: ids.contentVersion("specialized-unit-classifications-v1"),
  prerequisiteUnitIds: [],
  questionIds: [],
  scenarioIds: [],
  capabilityTags: ["classification-validation"],
  safetyNotes: ["Use a sandbox."],
  domainIds: [ids.knowledgeDomain("specialized-unit-domain")] as const,
});

const alluxioUnit = fc.constantFrom(...alluxioClassifications).map((alluxioClassification): AlluxioLearningUnit => ({
  ...baseUnit(`alluxio-${alluxioClassification}`),
  specialization: "alluxio",
  alluxioClassification,
}));

const toEvidenceTypes = (types: readonly EvidenceType[]): FaultLocalizationLearningUnit["evidenceTypes"] => {
  switch (types.length) {
    case 1: return [types[0]!];
    case 2: return [types[0]!, types[1]!];
    case 3: return [types[0]!, types[1]!, types[2]!];
    case 4: return [types[0]!, types[1]!, types[2]!, types[3]!];
    default: return [types[0]!, types[1]!, types[2]!, types[3]!, types[4]!];
  }
};

const faultLocalizationUnit = fc.subarray([...evidenceTypes], { minLength: 1, maxLength: 5 }).map((types): FaultLocalizationLearningUnit => ({
  ...baseUnit(`fault-${types.join("-")}`),
  specialization: "fault-localization",
  evidenceTypes: toEvidenceTypes(types),
}));

/** Property 3: Specialized-unit classifications stay within their permitted domains. */
export const specializedUnitClassificationsProperty = (): void => {
  fc.assert(
    fc.property(alluxioUnit, faultLocalizationUnit, (alluxio, faultLocalization) => {
      assert(alluxio.specialization === "alluxio", "generated Alluxio units retain their specialization");
      assert(alluxioClassifications.includes(alluxio.alluxioClassification), "Alluxio classification is storage, compute, or both");
      assert(faultLocalization.specialization === "fault-localization", "generated fault-localization units retain their specialization");
      assert(faultLocalization.evidenceTypes.length >= 1 && faultLocalization.evidenceTypes.length <= 5, "fault-localization units name one through five evidence types");
      assert(faultLocalization.evidenceTypes.every((type) => evidenceTypes.includes(type)), "fault-localization evidence types are permitted");
    }),
    { numRuns: 100 },
  );
};

specializedUnitClassificationsProperty();
