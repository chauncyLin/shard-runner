import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { loadScenarioPack } from "../src/simulation/pack-loader.js";
import type { ScenarioVariantId } from "../src/simulation/scenario-pack.js";
import { SimulationSession } from "../src/simulation/terminal.js";
import type { WorkspaceModel } from "../src/simulation/workspace.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataRoot = resolve(root, "capability-model", "simulation-data");
const webRoot = resolve(root, "web");
const port = Number(process.env.PORT ?? 4173);

const sessions = new Map<string, SessionRecord>();

const findPackPath = (moduleId: string): string => {
  for (const entry of readdirSync(dataRoot)) {
    const directory = join(dataRoot, entry);
    if (!statSync(directory).isDirectory()) continue;
    const candidate = join(directory, `${moduleId}.yml`);
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`scenario pack not found: ${moduleId}`);
};

const listModuleIds = (): string[] => readdirSync(dataRoot)
  .flatMap((entry) => {
    const directory = join(dataRoot, entry);
    if (!statSync(directory).isDirectory()) return [];
    return readdirSync(directory)
      .filter((file) => file.endsWith(".yml"))
      .map((file) => file.slice(0, -4));
  })
  .sort();

const sendJson = (response: ServerResponse, status: number, payload: unknown): void => {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(body);
};

const readBody = async (request: IncomingMessage): Promise<Record<string, unknown>> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 256 * 1024) throw new Error("request body too large");
    chunks.push(buffer);
  }
  if (chunks.length === 0) return {};
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("request body must be a JSON object");
  }
  return parsed as Record<string, unknown>;
};

interface SessionRecord {
  readonly session: SimulationSession;
  readonly moduleId: string;
  readonly variant: ScenarioVariantId;
  readonly createdAt: number;
  lastActiveAt: number;
}

const recordBy = (id: unknown): SessionRecord => {
  if (typeof id !== "string" || !sessions.has(id)) throw new Error("session not found");
  return sessions.get(id) as SessionRecord;
};

const staticTypes: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

const serveStatic = (pathname: string, response: ServerResponse): void => {
  const relative = pathname === "/" ? "index.html" : decodeURIComponent(pathname.replace(/^\/+/, ""));
  const file = resolve(webRoot, relative);
  if (!file.startsWith(webRoot + sep) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("not found");
    return;
  }
  response.writeHead(200, {
    "content-type": staticTypes[extname(file)] ?? "application/octet-stream",
    "cache-control": "no-store",
  });
  response.end(readFileSync(file));
};

const handle = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
  if (request.method === "GET" && url.pathname === "/api/scenarios") {
    sendJson(response, 200, { moduleIds: listModuleIds() });
    return;
  }
  if (request.method === "GET" && url.pathname === "/api/sessions") {
    const summaries = [...sessions.entries()]
      .map(([sessionId, record]) => {
        const model = record.session.model();
        return {
          sessionId,
          moduleId: record.moduleId,
          variant: record.variant,
          revealed: model.revealed.length,
          unrevealed: model.unrevealedCount,
          planAccepted: model.plan.accepted,
          rejections: model.rejections.length,
          createdAt: record.createdAt,
          lastActiveAt: record.lastActiveAt,
        };
      })
      .sort((left, right) => right.lastActiveAt - left.lastActiveAt);
    sendJson(response, 200, { sessions: summaries });
    return;
  }
  if (request.method === "GET") {
    const progressMatch = /^\/api\/session\/([^/]+)\/progress$/.exec(url.pathname);
    if (progressMatch !== null) {
      const record = recordBy(decodeURIComponent(progressMatch[1] ?? ""));
      const sessionId = progressMatch[1] ?? "";
      const model = record.session.model();
      sendJson(response, 200, {
        sessionId,
        moduleId: record.moduleId,
        variant: record.variant,
        host: model.profile.host,
        environment: model.environment,
        facts: model.facts,
        revealed: model.revealed.map((item) => item.id),
        unrevealedCount: model.unrevealedCount,
        panels: model.panels.map((panel) => ({ title: panel.title, evidenceId: panel.evidenceId })),
        plan: model.plan,
        rejections: model.rejections,
        score: model.score,
        recommendations: record.session.review().recommendations,
        createdAt: record.createdAt,
        lastActiveAt: record.lastActiveAt,
      });
      return;
    }
    const reviewMatch = /^\/api\/session\/([^/]+)\/review$/.exec(url.pathname);
    if (reviewMatch !== null) {
      const record = recordBy(decodeURIComponent(reviewMatch[1] ?? ""));
      if (url.searchParams.get("format") === "md") {
        response.writeHead(200, {
          "content-type": "text/markdown; charset=utf-8",
          "cache-control": "no-store",
        });
        response.end(record.session.reviewMarkdown());
      } else {
        sendJson(response, 200, { review: record.session.review() });
      }
      return;
    }
  }
  if (request.method === "GET" && !url.pathname.startsWith("/api/")) {
    serveStatic(url.pathname, response);
    return;
  }
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "method not allowed" });
    return;
  }
  const body = await readBody(request);
  if (url.pathname === "/api/session") {
    const moduleId = typeof body.moduleId === "string" ? body.moduleId : "";
    const variant = (typeof body.variant === "string" ? body.variant : "A").toUpperCase();
    if (!["A", "B", "C", "D"].includes(variant)) throw new Error("unknown variant");
    const pack = loadScenarioPack(readFileSync(findPackPath(moduleId), "utf8"));
    const session = new SimulationSession(pack, variant as ScenarioVariantId);
    const sessionId = randomUUID();
    const now = Date.now();
    sessions.set(sessionId, {
      session,
      moduleId,
      variant: variant as ScenarioVariantId,
      createdAt: now,
      lastActiveAt: now,
    });
    sendJson(response, 200, { sessionId, text: session.start(), model: session.model() });
    return;
  }
  const record = recordBy(body.sessionId);
  record.lastActiveAt = Date.now();
  const session = record.session;
  const runInput = (input: string): Readonly<{ text: string; model: WorkspaceModel }> => {
    const normalized = input.trim();
    const text = normalized === "/status"
      ? session.status()
      : normalized === "/panel"
        ? session.panels()
        : normalized === "/workspace" || normalized === "/w"
          ? session.workspace()
          : session.submit(input);
    return { text, model: session.model() };
  };
  if (url.pathname === "/api/input") {
    const input = typeof body.input === "string" ? body.input : "";
    sendJson(response, 200, runInput(input));
    return;
  }
  if (url.pathname === "/api/plan") {
    const fields = typeof body.fields === "object" && body.fields !== null
      ? body.fields as Record<string, unknown>
      : {};
    const lines = ["计划"];
    for (const [key, value] of Object.entries(fields)) {
      if (typeof value === "string" && value.trim().length > 0) lines.push(`${key}: ${value.trim()}`);
    }
    sendJson(response, 200, runInput(lines.join("\n")));
    return;
  }
  sendJson(response, 404, { error: "not found" });
};

const server = createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "unexpected error";
    sendJson(response, message === "session not found" ? 404 : 400, { error: message });
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`[sim-web] 仿真训练工作区：http://127.0.0.1:${port}`);
  console.log("[sim-web] 仅渲染合成状态，不会执行任何命令、查询或变更。");
});
