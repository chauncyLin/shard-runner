import { parse } from "yaml";
import {
  planFields,
  scenarioVariantIds,
  type EvidenceEntry,
  type EvidencePanel,
  type PlanField,
  type PlanGate,
  type RejectedOperationRule,
  type ScenarioPack,
  type ScenarioVariant,
  type ScenarioVariantId,
} from "./scenario-pack.js";

type UnknownRecord = Readonly<Record<string, unknown>>;

const fail = (path: string, message: string): never => {
  throw new Error(`invalid scenario pack at ${path}: ${message}`);
};

const asRecord = (value: unknown, path: string): UnknownRecord => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return fail(path, "expected a mapping");
  return value as UnknownRecord;
};

const asText = (value: unknown, path: string): string => {
  if (typeof value !== "string" || value.trim().length === 0) return fail(path, "expected a non-empty string");
  return value.trim();
};

const asTextArray = (value: unknown, path: string): readonly string[] => {
  if (!Array.isArray(value)) return fail(path, "expected an array");
  return value.map((item, index) => asText(item, `${path}[${index}]`));
};

const planFieldSet = new Set<string>(planFields);

const asPlanFields = (value: unknown, path: string): readonly PlanField[] =>
  asTextArray(value, path).map((field) => {
    if (!planFieldSet.has(field)) return fail(`${path}`, `unknown plan field "${field}"`);
    return field as PlanField;
  });

const parseEvidence = (value: unknown, path: string): readonly EvidenceEntry[] => {
  if (!Array.isArray(value)) return fail(path, "expected an evidence array");
  return value.map((item, index) => {
    const entryPath = `${path}[${index}]`;
    const record = asRecord(item, entryPath);
    const aliases = asTextArray(record["aliases"], `${entryPath}.aliases`);
    const [firstAlias, ...otherAliases] = aliases;
    if (firstAlias === undefined) return fail(`${entryPath}.aliases`, "expected at least one alias");
    return {
      id: asText(record["id"], `${entryPath}.id`),
      aliases: [firstAlias, ...otherAliases],
      requires: asTextArray(record["requires"], `${entryPath}.requires`),
      response: asText(record["response"], `${entryPath}.response`),
    };
  });
};

const parseRejectedOperations = (value: unknown, path: string): readonly RejectedOperationRule[] => {  if (!Array.isArray(value)) return fail(path, "expected a rejected_operations array");
  return value.map((item, index) => {
    const rulePath = `${path}[${index}]`;
    const record = asRecord(item, rulePath);
    return {
      match: asText(record["match"], `${rulePath}.match`),
      reason: asText(record["reason"], `${rulePath}.reason`),
      suggestedNext: asText(record["suggested_next"], `${rulePath}.suggested_next`),
    };
  });
};

const parsePanel = (value: unknown, path: string): EvidencePanel => {
  const record = asRecord(value, path);
  const title = asText(record["title"], `${path}.title`);
  const kind = asText(record["kind"], `${path}.kind`);
  if (kind === "table") {
    const columns = asTextArray(record["columns"], `${path}.columns`);
    const [firstColumn, ...otherColumns] = columns;
    if (firstColumn === undefined) return fail(`${path}.columns`, "expected at least one column");
    if (!Array.isArray(record["rows"])) return fail(`${path}.rows`, "expected an array");
    const rows = record["rows"].map((row, index) => {
      const cells = asTextArray(row, `${path}.rows[${index}]`);
      if (cells.length !== columns.length) return fail(`${path}.rows[${index}]`, `expected ${columns.length} cells`);
      return cells;
    });
    return { kind: "table", title, columns: [firstColumn, ...otherColumns], rows };
  }
  if (kind === "text") {
    return { kind: "text", title, lines: asTextArray(record["lines"], `${path}.lines`) };
  }
  return fail(`${path}.kind`, `unknown panel kind "${kind}"`);
};

const parsePanels = (
  value: unknown,
  path: string,
  evidenceIds: ReadonlySet<string>,
): Readonly<Record<string, EvidencePanel>> => {
  if (value === undefined) return {};
  const record = asRecord(value, path);
  const panels: Record<string, EvidencePanel> = {};
  for (const [evidenceId, panelValue] of Object.entries(record)) {
    if (!evidenceIds.has(evidenceId)) return fail(`${path}.${evidenceId}`, "panel must reference an existing evidence id");
    panels[evidenceId] = parsePanel(panelValue, `${path}.${evidenceId}`);
  }
  return panels;
};

const parsePlanGate = (value: unknown, path: string): PlanGate => {
  const record = asRecord(value, path);
  return {
    requiredFields: asPlanFields(record["required_fields"], `${path}.required_fields`),
    result: asText(record["result"], `${path}.result`),
  };
};

const parseVariant = (value: unknown, path: string): ScenarioVariant => {
  const record = asRecord(value, path);
  const initial = asRecord(record["initial"], `${path}.initial`);
  const evidence = parseEvidence(record["evidence"], `${path}.evidence`);
  const evidenceIds = new Set<string>();
  for (const entry of evidence) {
    if (evidenceIds.has(entry.id)) return fail(`${path}.evidence`, `duplicate evidence id "${entry.id}"`);
    evidenceIds.add(entry.id);
  }
  for (const entry of evidence) {
    for (const requiredId of entry.requires) {
      if (!evidenceIds.has(requiredId)) return fail(`${path}.evidence.${entry.id}.requires`, `unknown evidence id "${requiredId}"`);
    }
  }
  return {
    initial: {
      environment: asText(initial["environment"], `${path}.initial.environment`),
      facts: asTextArray(initial["facts"], `${path}.initial.facts`),
      availableOperations: asTextArray(initial["available_operations"], `${path}.initial.available_operations`),
    },
    evidence,
    panels: parsePanels(record["panels"], `${path}.panels`, evidenceIds),
    rejectedOperations: parseRejectedOperations(record["rejected_operations"], `${path}.rejected_operations`),
    planGate: parsePlanGate(record["plan_gate"], `${path}.plan_gate`),
  };
};

const parseVariantRecord = (
  value: unknown,
  path: string,
): Readonly<Partial<Record<ScenarioVariantId, ScenarioVariant>>> => {
  const record = asRecord(value, path);
  const variants: Partial<Record<ScenarioVariantId, ScenarioVariant>> = {};
  for (const variantId of scenarioVariantIds) {
    const raw = record[variantId];
    if (raw === undefined) continue;
    variants[variantId] = parseVariant(raw, `${path}.${variantId}`);
  }
  if (Object.keys(variants).length === 0) return fail(path, "expected at least one variant");
  return variants;
};

/** Parses one simulation-data YAML document into a validated pack. No file, network or environment access. */
export const loadScenarioPack = (yamlText: string): ScenarioPack => {
  const root = asRecord(parse(yamlText) as unknown, "root");
  return {
    moduleId: asText(root["module_id"], "module_id"),
    variants: parseVariantRecord(root["variants"], "variants"),
  };
};

/** Returns every variant id in canonical order, for clients and validation scripts. */
export const variantIds = scenarioVariantIds;
