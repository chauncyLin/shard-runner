import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { loadScenarioPack } from "../src/simulation/pack-loader.js";
import type { ScenarioVariantId } from "../src/simulation/scenario-pack.js";
import { SimulationSession } from "../src/simulation/terminal.js";

const moduleId = process.argv[2] ?? "LIN-01";
const requestedVariant = (process.argv[3] ?? "B").toUpperCase();
if (!["A", "B", "C", "D"].includes(requestedVariant)) {
  console.error(`unknown variant: ${requestedVariant}`);
  process.exit(1);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataRoot = resolve(root, "capability-model", "simulation-data");

const findPackPath = (id: string): string => {
  for (const entry of readdirSync(dataRoot)) {
    const directory = join(dataRoot, entry);
    if (!statSync(directory).isDirectory()) continue;
    const candidate = join(directory, `${id}.yml`);
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`scenario pack not found: ${id}`);
};

const pack = loadScenarioPack(readFileSync(findPackPath(moduleId), "utf8"));
const session = new SimulationSession(pack, requestedVariant as ScenarioVariantId);

console.log(session.start());
console.log("（输入 /status 查看状态，/panel 查看已揭示面板，/workspace 查看工作区，exit 退出；所有输出均为合成数据。）");

const readline = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const prompt = (): void => {
  if (process.stdin.isTTY) readline.prompt();
};

readline.setPrompt("> ");
prompt();

readline.on("line", (line) => {
  const input = line.trim();
  if (["exit", "quit", "退出"].includes(input.toLocaleLowerCase())) {
    readline.close();
    return;
  }
  if (input === "/status") {
    console.log(session.status());
  } else if (input === "/panel") {
    console.log(session.panels());
  } else if (input === "/workspace" || input === "/w") {
    console.log(session.workspace());
  } else {
    console.log(session.submit(line));
  }
  prompt();
});

readline.on("close", () => {
  console.log("仿真会话结束。");
});
