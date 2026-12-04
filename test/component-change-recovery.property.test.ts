import * as fc from "fast-check";
import {
  componentLayerUnits,
  componentTechnologies,
  componentTechnologyCoverage,
  type ComponentChangeCapability,
  type ComponentTechnology,
} from "../src/domain/index.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const requiredChangeCoverage: readonly ComponentChangeCapability[] = [
  "version-upgrade",
  "parameter-change",
  "failure-recovery",
  "rollback",
];

/**
 * Property 5: Component changes have recovery coverage.
 * **Validates: Requirements 4.11**
 */
export const componentChangeRecoveryCoverageProperty = async (): Promise<void> => {
  await fc.assert(
    fc.asyncProperty(
      fc.subarray([...componentTechnologies], { minLength: 1 }),
      async (representedTechnologies: readonly ComponentTechnology[]) => {
        for (const technology of representedTechnologies) {
          const unit = componentLayerUnits.find((candidate) => candidate.topic === technology);
          assert(unit !== undefined, `${technology} has a retained component learning unit`);

          const coverage = componentTechnologyCoverage.filter((candidate) => candidate.technology === technology);
          assert(coverage.length === 1, `${technology} has exactly one change-recovery coverage entry`);
          const lifecycleCoverage = coverage[0]!;

          assert(lifecycleCoverage.unitId === unit!.id, `${technology} lifecycle coverage references its learning unit`);
          for (const capability of requiredChangeCoverage) {
            assert(lifecycleCoverage.changeCapabilities.includes(capability), `${technology} lifecycle coverage includes ${capability}`);
            assert(unit!.capabilityTags.includes(capability), `${technology} learning content includes ${capability}`);
          }
        }
      },
    ),
    { numRuns: 100 },
  );
};

void componentChangeRecoveryCoverageProperty();
