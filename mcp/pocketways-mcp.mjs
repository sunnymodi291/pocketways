#!/usr/bin/env node
// Pocketways MCP bridge: for AI apps that can only start a local program (the "stdio" kind of MCP server).
// It reads one JSON-RPC message per line on stdin, sends each to the Pocketways MCP endpoint over HTTPS and writes the
// answers, one per line, to stdout. No dependencies; needs Node 18 or newer. Apps that accept a server URL do not need this:
// give them https://pocketways.vercel.app/api/mcp directly.
//
//   node pocketways-mcp.mjs                 (uses the live site)
//   node pocketways-mcp.mjs --url http://localhost:3100/api/mcp
//   POCKETWAYS_MCP_URL=... node pocketways-mcp.mjs
import { createInterface } from "node:readline";

const argUrl = (() => { const i = process.argv.indexOf("--url"); return i > 0 ? process.argv[i + 1] : undefined; })();
const URL_ = argUrl || process.env.POCKETWAYS_MCP_URL || "https://pocketways.vercel.app/api/mcp";
const TIMEOUT_MS = 30_000;
let protocolVersion = null; // learned from the initialize answer, then sent on every later request

const log = (...a) => process.stderr.write(`[pocketways-mcp] ${a.join(" ")}\n`);
const send = (m) => process.stdout.write(JSON.stringify(m) + "\n");
const fail = (id, code, message) => id !== undefined && id !== null && send({ jsonrpc: "2.0", id, error: { code, message } });

/** Events in an event-stream body that carry a message. */
function* events(body) {
  for (const block of body.split(/\r?\n\r?\n/)) {
    const data = block.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
    if (data) yield data;
  }
}

async function forward(line) {
  let msg;
  try { msg = JSON.parse(line); } catch { return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); }
  const id = Array.isArray(msg) ? undefined : msg.id;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(URL_, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(protocolVersion ? { "MCP-Protocol-Version": protocolVersion } : {}) },
        body: line,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 202 || res.status === 204) return;
      const body = await res.text();
      const type = res.headers.get("content-type") || "";
      const parts = type.includes("text/event-stream") ? [...events(body)] : body ? [body] : [];
      if (!parts.length) return fail(id, -32603, `The server answered ${res.status} with no body`);
      for (const p of parts) {
        let out; try { out = JSON.parse(p); } catch { return fail(id, -32603, `The server sent something that is not JSON (HTTP ${res.status})`); }
        for (const m of Array.isArray(out) ? out : [out]) {
          if (m?.result?.protocolVersion) protocolVersion = m.result.protocolVersion;
          send(m);
        }
      }
      return;
    } catch (e) {
      if (attempt === 2) { log("request failed:", e?.message || e); return fail(id, -32603, `Could not reach ${URL_}: ${e?.message || e}`); }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
}

log(`bridging stdio to ${URL_}`);
const pending = new Set();
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  if (!line.trim()) return;
  const p = forward(line).finally(() => pending.delete(p));
  pending.add(p);
});
// when the app closes stdin, finish what is in flight, then exit
rl.on("close", async () => { await Promise.allSettled([...pending]); process.exit(0); });
