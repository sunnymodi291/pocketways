import { check, type Schema } from "./schema";

/**
 * A dependency-free Model Context Protocol server core: JSON-RPC 2.0 messages in, answers out. It knows nothing about HTTP or
 * Next.js, so the same code answers the web endpoint, the stdio bridge's tests and any other transport. It is stateless
 * (no session is kept between calls), which is what makes it work on serverless hosting and behind any client.
 */

/** Newest first. A client asking for any of these gets it; anything else gets the newest we speak. */
export const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

export interface Ctx {
  /** the public address of the website, used for links in answers */
  site: string;
  now: () => Date;
  /** the public-holiday feed (already cached by the caller) */
  holidays: () => Promise<import("../holidays").Holiday[]>;
}

export type Block =
  | { type: "text"; text: string; annotations?: { audience?: ("user" | "assistant")[]; priority?: number } }
  | { type: "resource_link"; uri: string; name: string; title?: string; description?: string; mimeType?: string };

export interface ToolResult { content: Block[]; structuredContent?: Record<string, unknown>; isError?: boolean }

export interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Schema;
  outputSchema?: Schema;
  annotations: { title?: string; readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };
  run: (args: Record<string, unknown>, ctx: Ctx) => Promise<ToolResult> | ToolResult;
}

export interface ResourceContent { uri: string; mimeType: string; text: string }
export interface Resource { uri: string; name: string; title: string; description: string; mimeType: string; read: (ctx: Ctx) => Promise<string> | string }
export interface ResourceTemplate {
  uriTemplate: string;
  /** a pattern the concrete address must match, with the named parts captured */
  match: RegExp;
  name: string;
  title: string;
  description: string;
  mimeType: string;
  read: (vars: Record<string, string>, ctx: Ctx) => Promise<string | null> | string | null;
  /** concrete addresses to list in `resources/list` */
  list?: (ctx: Ctx) => { uri: string; name: string; title?: string; description?: string }[];
  /** suggestions while someone types a value for a placeholder */
  complete?: (arg: string, value: string, ctx: Ctx) => string[];
}

export interface PromptArg { name: string; description: string; required?: boolean; complete?: (value: string, ctx: Ctx) => string[] }
export interface PromptMessage { role: "user" | "assistant"; content: { type: "text"; text: string } }
export interface Prompt {
  name: string;
  title: string;
  description: string;
  arguments: PromptArg[];
  get: (args: Record<string, string>, ctx: Ctx) => PromptMessage[] | Promise<PromptMessage[]>;
}

export interface Registry {
  info: { name: string; title: string; version: string };
  instructions: string;
  tools: Tool[];
  resources: Resource[];
  templates: ResourceTemplate[];
  prompts: Prompt[];
}

export interface RpcRequest { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: unknown }
export interface RpcResponse { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string; data?: unknown } }

export const E = { parse: -32700, request: -32600, method: -32601, params: -32602, internal: -32603, notFound: -32002 } as const;

class RpcError extends Error {
  constructor(public code: number, message: string, public data?: unknown) { super(message); }
}

const err = (id: RpcResponse["id"], code: number, message: string, data?: unknown): RpcResponse => ({ jsonrpc: "2.0", id, error: { code, message, ...(data !== undefined ? { data } : {}) } });
const okRes = (id: RpcResponse["id"], result: unknown): RpcResponse => ({ jsonrpc: "2.0", id, result });

const PAGE = 50;
function page<T>(list: T[], cursor: unknown): { items: T[]; nextCursor?: string } {
  let at = 0;
  if (typeof cursor === "string" && cursor) {
    const n = /^[A-Za-z0-9_-]+$/.test(cursor) ? Number(Buffer.from(cursor, "base64url").toString("utf8")) : NaN;
    if (!Number.isInteger(n) || n < 0 || n > list.length) throw new RpcError(E.params, "Invalid cursor");
    at = n;
  }
  const items = list.slice(at, at + PAGE);
  return { items, ...(at + PAGE < list.length ? { nextCursor: Buffer.from(String(at + PAGE)).toString("base64url") } : {}) };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

const toolJson = (t: Tool) => ({
  name: t.name,
  title: t.title,
  description: t.description,
  inputSchema: t.inputSchema,
  ...(t.outputSchema ? { outputSchema: t.outputSchema } : {}),
  annotations: { title: t.title, ...t.annotations },
});

/** What a missing or broken tool call becomes: a result the model can read and act on, not a protocol error. */
const toolError = (text: string): ToolResult => ({ isError: true, content: [{ type: "text", text }] });

export async function callTool(reg: Registry, name: unknown, rawArgs: unknown, ctx: Ctx): Promise<ToolResult> {
  const tool = reg.tools.find((t) => t.name === name);
  if (!tool) throw new RpcError(E.params, `Unknown tool: ${String(name)}`);
  const { value, errors } = check(tool.inputSchema, rawArgs === undefined ? {} : rawArgs);
  if (errors.length) return toolError(`The arguments were not accepted:\n- ${errors.join("\n- ")}\nCheck the tool's input schema and call it again.`);
  try {
    const r = await tool.run(obj(value), ctx);
    return r;
  } catch (e) {
    if (e instanceof ToolFail) return toolError(e.message);
    console.error("mcp tool failed", tool.name, e);
    return toolError("The tool failed on our side. Try again in a moment.");
  }
}

/** Thrown by a tool for a mistake the caller can fix (an unknown city, say). The message goes back to the model as is. */
export class ToolFail extends Error {}

function readResource(reg: Registry, uri: unknown, ctx: Ctx): Promise<ResourceContent[]> | ResourceContent[] {
  if (typeof uri !== "string" || !uri) throw new RpcError(E.params, "uri is required");
  const fixed = reg.resources.find((r) => r.uri === uri);
  if (fixed) return Promise.resolve(fixed.read(ctx)).then((text) => [{ uri, mimeType: fixed.mimeType, text }]);
  for (const t of reg.templates) {
    const m = t.match.exec(uri);
    if (!m) continue;
    return Promise.resolve(t.read({ ...m.groups } as Record<string, string>, ctx)).then((text) => {
      if (text == null) throw new RpcError(E.notFound, `Resource not found: ${uri}`, { uri });
      return [{ uri, mimeType: t.mimeType, text }];
    });
  }
  throw new RpcError(E.notFound, `Resource not found: ${uri}`, { uri });
}

async function dispatch(reg: Registry, method: string, params: unknown, ctx: Ctx): Promise<unknown> {
  const p = obj(params);
  switch (method) {
    case "initialize": {
      const asked = typeof p.protocolVersion === "string" ? p.protocolVersion : "";
      const protocolVersion = (PROTOCOL_VERSIONS as readonly string[]).includes(asked) ? asked : PROTOCOL_VERSIONS[0];
      return {
        protocolVersion,
        capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false }, prompts: { listChanged: false }, completions: {}, logging: {} },
        serverInfo: reg.info,
        instructions: reg.instructions,
      };
    }
    case "ping":
      return {};
    case "logging/setLevel":
      return {};
    case "tools/list": {
      const r = page(reg.tools.map(toolJson), p.cursor);
      return { tools: r.items, ...(r.nextCursor ? { nextCursor: r.nextCursor } : {}) };
    }
    case "tools/call":
      return callTool(reg, p.name, p.arguments, ctx);
    case "resources/list": {
      const all = [
        ...reg.resources.map((r) => ({ uri: r.uri, name: r.name, title: r.title, description: r.description, mimeType: r.mimeType })),
        ...reg.templates.flatMap((t) => (t.list ? t.list(ctx).map((x) => ({ ...x, mimeType: t.mimeType })) : [])),
      ];
      const r = page(all, p.cursor);
      return { resources: r.items, ...(r.nextCursor ? { nextCursor: r.nextCursor } : {}) };
    }
    case "resources/templates/list": {
      const r = page(reg.templates.map((t) => ({ uriTemplate: t.uriTemplate, name: t.name, title: t.title, description: t.description, mimeType: t.mimeType })), p.cursor);
      return { resourceTemplates: r.items, ...(r.nextCursor ? { nextCursor: r.nextCursor } : {}) };
    }
    case "resources/read":
      return { contents: await readResource(reg, p.uri, ctx) };
    case "prompts/list": {
      const r = page(reg.prompts.map((x) => ({ name: x.name, title: x.title, description: x.description, arguments: x.arguments.map(({ name, description, required }) => ({ name, description, required: !!required })) })), p.cursor);
      return { prompts: r.items, ...(r.nextCursor ? { nextCursor: r.nextCursor } : {}) };
    }
    case "prompts/get": {
      const pr = reg.prompts.find((x) => x.name === p.name);
      if (!pr) throw new RpcError(E.params, `Unknown prompt: ${String(p.name)}`);
      const given = obj(p.arguments);
      const args: Record<string, string> = {};
      for (const a of pr.arguments) {
        const v = given[a.name];
        if (v !== undefined && v !== null && String(v).trim()) args[a.name] = String(v).trim();
        else if (a.required) throw new RpcError(E.params, `Missing required argument: ${a.name}`);
      }
      return { description: pr.description, messages: await pr.get(args, ctx) };
    }
    case "completion/complete": {
      const ref = obj(p.ref), arg = obj(p.argument);
      const name = String(arg.name ?? ""), value = String(arg.value ?? "");
      let values: string[] = [];
      if (ref.type === "ref/prompt") values = reg.prompts.find((x) => x.name === ref.name)?.arguments.find((a) => a.name === name)?.complete?.(value, ctx) ?? [];
      else if (ref.type === "ref/resource") values = reg.templates.find((t) => t.uriTemplate === ref.uri)?.complete?.(name, value, ctx) ?? [];
      else throw new RpcError(E.params, "ref.type must be ref/prompt or ref/resource");
      return { completion: { values: values.slice(0, 100), total: values.length, hasMore: values.length > 100 } };
    }
    default:
      throw new RpcError(E.method, `Method not found: ${method}`);
  }
}

/** One JSON-RPC message. Notifications (no id) and stray responses get no answer. */
export async function handleMessage(reg: Registry, msg: unknown, ctx: Ctx): Promise<RpcResponse | null> {
  const m = obj(msg);
  if (m.jsonrpc !== "2.0") return err(null, E.request, "Invalid Request: jsonrpc must be \"2.0\"");
  const hasId = m.id !== undefined && m.id !== null;
  if (typeof m.method !== "string") return hasId || "result" in m || "error" in m ? null : err(null, E.request, "Invalid Request: method is required");
  if (!hasId) return null; // a notification such as notifications/initialized or notifications/cancelled
  const id = m.id as string | number;
  try {
    return okRes(id, await dispatch(reg, m.method, m.params, ctx));
  } catch (e) {
    if (e instanceof RpcError) return err(id, e.code, e.message, e.data);
    console.error("mcp failed", m.method, e);
    return err(id, E.internal, "Internal error");
  }
}

/** A whole request body: one message or a batch. Returns what to send back, or null when there is nothing to say (answer 202). */
export async function handleBody(reg: Registry, body: unknown, ctx: Ctx): Promise<RpcResponse | RpcResponse[] | null> {
  if (Array.isArray(body)) {
    if (!body.length) return err(null, E.request, "Invalid Request: empty batch");
    if (body.length > 20) return err(null, E.request, "Invalid Request: at most 20 messages in a batch");
    const out = (await Promise.all(body.map((x) => handleMessage(reg, x, ctx)))).filter((x): x is RpcResponse => x !== null);
    return out.length ? out : null;
  }
  return handleMessage(reg, body, ctx);
}
