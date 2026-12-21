import { eventsOf, type McpEvent } from "./usage";
import { E, handleBody, PROTOCOL_VERSIONS, type Ctx, type Registry, type RpcResponse } from "./protocol";

/**
 * The web side of the MCP server (the "Streamable HTTP" transport): one URL that accepts JSON-RPC by POST. It is stateless
 * (no session id is issued), so it works the same on serverless hosting, behind a load balancer and from any client.
 * Written against the standard Request and Response, with its dependencies passed in so tests need no server.
 */
export const MAX_BODY = 64 * 1024;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*", // public, read-only, no cookies or logins involved: any web-based client may call it
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
};

export interface Deps {
  registry: Registry;
  ctx: Ctx;
  /** make sure the catalog is loaded (the database read, cached) */
  ready: () => Promise<void>;
  /** false when this caller has used too many requests this hour */
  allow: (req: Request) => Promise<boolean>;
  /** told what happened (tool calls, failures, which app connected) once the answer is ready; optional */
  record?: (events: McpEvent[]) => void;
}

const reply = (status: number, body?: unknown, extra: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { ...CORS, ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...extra } });
const rpcError = (status: number, code: number, message: string, extra?: Record<string, string>) => reply(status, { jsonrpc: "2.0", id: null, error: { code, message } } satisfies RpcResponse, extra);
const sse = (payload: unknown) => new Response(`event: message\ndata: ${JSON.stringify(payload)}\n\n`, { status: 200, headers: { ...CORS, "Content-Type": "text/event-stream" } });

export const options = () => new Response(null, { status: 204, headers: CORS });

export function get(req: Request, site: string) {
  const accept = req.headers.get("accept") ?? "";
  // someone opened the address in a browser: show the setup page instead of an error
  if (accept.includes("text/html")) return new Response(null, { status: 302, headers: { Location: `${site}/mcp`, "Cache-Control": "no-store" } });
  // there is no server-to-client stream to offer (the server is stateless), which the protocol allows
  return rpcError(405, E.method, "This server answers POST requests. Send JSON-RPC messages with POST.", { Allow: "POST, OPTIONS" });
}

export const del = () => rpcError(405, E.method, "This server keeps no sessions, so there is nothing to delete.", { Allow: "POST, OPTIONS" });

export async function post(req: Request, deps: Deps): Promise<Response> {
  const version = req.headers.get("mcp-protocol-version");
  if (version && !(PROTOCOL_VERSIONS as readonly string[]).includes(version)) return rpcError(400, E.request, `Unsupported MCP-Protocol-Version: ${version}. Supported: ${PROTOCOL_VERSIONS.join(", ")}.`);
  const type = (req.headers.get("content-type") ?? "").toLowerCase();
  if (type && !type.includes("json")) return rpcError(415, E.request, "Content-Type must be application/json.");

  const raw = await req.text();
  if (raw.length > MAX_BODY) return rpcError(413, E.request, "The request is too large.");
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return rpcError(400, E.parse, "Parse error: the body is not valid JSON."); }

  if (!(await deps.allow(req))) return rpcError(429, E.internal, "Too many requests. Please wait a little and try again.", { "Retry-After": "60" });
  try { await deps.ready(); } catch (e) { console.error("mcp catalog not ready", e); return rpcError(503, E.internal, "The trip catalog is not available right now. Try again shortly."); }

  const out = await handleBody(deps.registry, body, deps.ctx);
  if (deps.record) { try { deps.record(eventsOf(body, out, deps.registry.tools.map((t) => t.name))); } catch { /* counting never breaks an answer */ } }
  if (out === null) return new Response(null, { status: 202, headers: CORS }); // notifications and responses: accepted, nothing to say
  const accept = req.headers.get("accept") ?? "";
  if (accept.includes("text/event-stream") && !accept.includes("application/json")) return sse(out);
  const first = Array.isArray(out) ? null : out;
  return reply(200, out, first?.result && typeof first.result === "object" && "protocolVersion" in first.result ? { "Mcp-Protocol-Version": String((first.result as { protocolVersion: string }).protocolVersion) } : {});
}
