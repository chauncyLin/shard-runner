import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadScenarioPack } from "../src/simulation/pack-loader.js";
import { renderEvidencePanel } from "../src/simulation/panel-render.js";
import { startSimulation, submitSimulationInput } from "../src/simulation/scenario-session.js";
import { simulationKernelExamples } from "../test/simulation-kernel.test.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataRoot = resolve(root, "capability-model", "simulation-data");

const files: string[] = [];
for (const entry of readdirSync(dataRoot)) {
  const full = join(dataRoot, entry);
  if (!statSync(full).isDirectory()) continue;
  for (const file of readdirSync(full)) {
    if (file.endsWith(".yml")) files.push(join(full, file));
  }
}

let packs = 0;
let variants = 0;
let planGates = 0;
let panels = 0;

for (const file of files.sort()) {
  const pack = loadScenarioPack(readFileSync(file, "utf8"));
  packs += 1;
  for (const variantId of ["A", "B", "C", "D"] as const) {
    const variant = pack.variants[variantId];
    if (variant === undefined) throw new Error(`${pack.moduleId} is missing variant ${variantId}`);
    variants += 1;
    let state = startSimulation(pack, variantId);
    for (const evidence of variant.evidence.filter((entry) => entry.requires.length === 0)) {
      const alias = evidence.aliases[0];
      if (alias !== undefined) state = submitSimulationInput(state, variant, alias).state;
    }
    const planBlock = ["计划", ...variant.planGate.requiredFields.map((field) => `${field}: synthetic ${field} value`)].join("\n");
    const plan = submitSimulationInput(state, variant, planBlock);
    if (plan.outcome.kind !== "plan-accepted") {
      throw new Error(`${pack.moduleId}/${variantId} plan gate did not accept a complete plan: ${plan.outcome.kind}`);
    }
    planGates += 1;
    for (const panel of Object.values(variant.panels)) {
      if (renderEvidencePanel(panel).trim().length === 0) throw new Error(`${pack.moduleId}/${variantId} rendered an empty panel`);
      panels += 1;
    }
  }
}

simulationKernelExamples();
console.log("simulation kernel examples: passed");
console.log(`scenario packs: ${packs}, variants: ${variants}, plan gates passed: ${planGates}, panels rendered: ${panels}`);
