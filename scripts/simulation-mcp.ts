import { createInterface } from "node:readline";

/**
 * Minimal stdio MCP server for the simulation workspace.
 * It is a read-only proxy over the local sim-server HTTP API; it never executes
 * commands, never writes files and never exposes unrevealed evidence.
 */

const baseUrl = (process.env.SIM_BASE_URL ?? "http://127.0.0.1:4173").replace(/\/+$/, "");

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: unknown;
}

type JsonRpcId = string | number | null;

const send = (payload: unknown): void => {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
};

const reply = (id: JsonRpcId, result: unknown): void => send({ jsonrpc: "2.0", id, result });
const replyError = (id: JsonRpcId, code: number, message: string): void => send({
  jsonrpc: "2.0",
  id,
  error: { code, message },
});

const textResult = (text: string, isError = false): unknown => ({
  content: [{ type: "text", text }],
  ...(isError ? { isError: true } : {}),
});

const toText = (value: unknown): string => (typeof value === "string" ? value : JSON.stringify(value, null, 2));

const getJson = async (path: string): Promise<unknown> => {
  const response = await fetch(`${baseUrl}${path}`);
  if (!response.ok) throw new Error(`HTTP ${response.status} ${path}`);
  return response.json();
};

const getText = async (path: string): Promise<string> => {
  const response = await fetch(`${baseUrl}${path}`);
  if (!response.ok) throw new Error(`HTTP ${response.status} ${path}`);
  return response.text();
};

const resolveSessionId = async (sessionId: unknown): Promise<string> => {
  if (typeof sessionId === "string" && sessionId.trim().length > 0) return sessionId.trim();
  const data = await getJson("/api/sessions") as { sessions?: ReadonlyArray<{ sessionId?: string }> };
  const latest = data.sessions?.[0]?.sessionId;
  if (latest === undefined) throw new Error("暂无前端会话。请先运行 npm run sim:web 并在浏览器打开工作区。");
  return latest;
};

const toolDefinitions = [
  {
    name: "list_scenarios",
    description: "列出可用的合成训练场景编号（如 STO-01、CMP-01），用于给学习者建议练习顺序。",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_simulations",
    description: "列出当前前端中活跃的仿真会话及进度摘要（场景、变体、证据数、计划状态、拒绝次数）。",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_simulation_progress",
    description: "读取指定或最近活跃会话的实时进度：已揭示证据、面板、计划字段、安全拒绝、评分与建议。只返回已揭示内容。",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", description: "会话 ID；省略时使用最近活跃会话。" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_simulation_review",
    description: "读取会话复盘。默认返回结构化 JSON；format=markdown 时返回可读的 Markdown 摘要。只包含已揭示证据与过程记录。",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", description: "会话 ID；省略时使用最近活跃会话。" },
        format: { type: "string", enum: ["json", "markdown"], description: "输出格式，默认 json。" },
      },
      additionalProperties: false,
    },
  },
] as const;

const callTool = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
  switch (name) {
    case "list_scenarios":
      return textResult(toText(await getJson("/api/scenarios")));
    case "list_simulations":
      return textResult(toText(await getJson("/api/sessions")));
    case "get_simulation_progress": {
      const sessionId = await resolveSessionId(args.sessionId);
      const data = await getJson(`/api/session/${encodeURIComponent(sessionId)}/progress`);
      return textResult(toText(data));
    }
    case "get_simulation_review": {
      const sessionId = await resolveSessionId(args.sessionId);
      if (args.format === "markdown") {
        return textResult(await getText(`/api/session/${encodeURIComponent(sessionId)}/review?format=md`));
      }
      return textResult(toText(await getJson(`/api/session/${encodeURIComponent(sessionId)}/review`)));
    }
    default:
      throw new Error(`unknown tool: ${name}`);
  }
};

const handleRequest = async (request: JsonRpcRequest): Promise<void> => {
  const id = request.id ?? null;
  if (request.id === undefined) return;
  switch (request.method) {
    case "initialize":
      reply(id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "shard-runner-simulation", version: "0.1.0" },
      });
      return;
    case "ping":
      reply(id, {});
      return;
    case "tools/list":
      reply(id, { tools: toolDefinitions });
      return;
    case "tools/call": {
      const params = (request.params ?? {}) as { name?: unknown; arguments?: unknown };
      if (typeof params.name !== "string") {
        replyError(id, -32602, "tools/call requires a tool name");
        return;
      }
      const args = (typeof params.arguments === "object" && params.arguments !== null
        ? params.arguments
        : {}) as Record<string, unknown>;
      try {
        reply(id, await callTool(params.name, args));
      } catch (error) {
        const message = error instanceof Error ? error.message : "unexpected error";
        reply(id, textResult(`读取模拟进度失败：${message}。请确认 npm run sim:web 正在运行，并已打开前端页面。`, true));
      }
      return;
    }
    default:
      replyError(id, -32601, `method not found: ${request.method}`);
  }
};

const rl = createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (trimmed.length === 0) return;
  let parsed: JsonRpcRequest;
  try {
    parsed = JSON.parse(trimmed) as JsonRpcRequest;
  } catch {
    replyError(null, -32700, "invalid JSON");
    return;
  }
  void handleRequest(parsed);
});

process.stderr.write(`[shard-runner-simulation-mcp] ready · proxy ${baseUrl}\n`);
