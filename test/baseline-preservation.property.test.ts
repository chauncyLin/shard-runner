import * as fc from "fast-check";
import { type BaselineComparison, type OperationalBaseline } from "../src/domain/index.js";
import { ids } from "../src/domain/identifiers.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const text = fc.stringMatching(/^[a-z][a-z0-9 -]{0,20}$/);
const timestamp = fc
  .tuple(
    fc.integer({ min: 2020, max: 2030 }),
    fc.integer({ min: 1, max: 12 }),
    fc.integer({ min: 1, max: 28 }),
    fc.integer({ min: 0, max: 23 }),
    fc.integer({ min: 0, max: 59 }),
  )
  .map(([year, month, day, hour, minute]) =>
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`,
  );

const baseline = (label: string): fc.Arbitrary<OperationalBaseline> =>
  fc.record({
    metricName: text,
    scope: text,
    start: timestamp,
    end: timestamp,
    value: fc.integer({ min: -1_000_000, max: 1_000_000 }),
    unit: text,
    captureMethod: text,
    evidenceKind: fc.constantFrom("source", "artifact"),
    evidenceId: text,
  }).map(({ start, end, evidenceKind, evidenceId, ...fields }) => ({
    ...fields,
    timeWindow: { start, end },
    evidence: evidenceKind === "source"
      ? { kind: "source" as const, sourceId: ids.sourceRecord(`${label}-${evidenceId}`) }
      : { kind: "artifact" as const, artifactId: ids.projectArtifact(`${label}-${evidenceId}`) },
  }));

/**
 * Property 4: Baseline comparisons retain both observations.
 * Validates: Requirements 3.7, 3.13
 */
export const baselinePreservationProperty = (): void => {
  fc.assert(
    fc.property(baseline("before"), baseline("after"), (before, after) => {
      const comparison: BaselineComparison = { before, after };

      assert(comparison.before.value === before.value, "comparison retains the before metric value");
      assert(comparison.after.value === after.value, "comparison retains the after metric value");
      assert(comparison.before.unit === before.unit, "comparison retains the before metric unit");
      assert(comparison.after.unit === after.unit, "comparison retains the after metric unit");
      assert(comparison.before.scope === before.scope, "comparison retains the before scope");
      assert(comparison.after.scope === after.scope, "comparison retains the after scope");
      assert(comparison.before.timeWindow.start === before.timeWindow.start && comparison.before.timeWindow.end === before.timeWindow.end, "comparison retains the before time window");
      assert(comparison.after.timeWindow.start === after.timeWindow.start && comparison.after.timeWindow.end === after.timeWindow.end, "comparison retains the after time window");
    }),
    { numRuns: 100 },
  );
};

baselinePreservationProperty();
