import { like, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimits } from "@/db/schema";

/**
 * How the MCP server is used: calls per tool, failed calls and which kind of app connected, counted per day. Kept as small
 * counters in the rate_limits table (key "mcp:call:2026-12-21:search_trips"), so no new table is needed. Nothing about the
 * person is stored: no address, no question, no arguments. Only a tool name and a coarse app group.
 */
export type McpEvent = { kind: "call" | "fail" | "app"; name: string };

/** A day runs on Indian time, like the rest of the admin pages. */
export const mcpDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);

/** The app groups we tell apart. Anything else is "other", so a caller cannot make up new counter names. */
const APPS: [RegExp, string][] = [
  [/claude/i, "Claude"],
  [/chatgpt|openai/i, "ChatGPT"],
  [/cursor/i, "Cursor"],
  [/vscode|visual studio|copilot/i, "VS Code"],
  [/windsurf|codeium/i, "Windsurf"],
  [/gemini/i, "Gemini"],
  [/cline|roo/i, "Cline"],
  [/zed/i, "Zed"],
  [/inspector/i, "MCP Inspector"],
  [/mcp-remote/i, "mcp-remote"],
  [/pocketways-mcp/i, "npm bridge"],
  [/pocketways-web/i, "Website test"],
];
export const appGroup = (name: unknown): string => {
  const s = typeof name === "string" ? name.slice(0, 80) : "";
  return APPS.find(([re]) => re.test(s))?.[1] ?? "Other";
};

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** What to count for one request, from the messages that came in and the answers that went out. Never throws. */
export function eventsOf(body: unknown, out: unknown, tools: string[]): McpEvent[] {
  const events: McpEvent[] = [];
  try {
    const answers = new Map<unknown, Record<string, unknown>>();
    for (const a of Array.isArray(out) ? out : [out]) { const o = obj(a); if (o && "id" in o) answers.set(o.id, o); }
    for (const m of Array.isArray(body) ? body : [body]) {
      const msg = obj(m);
      const params = obj(msg?.params);
      if (msg?.method === "initialize") events.push({ kind: "app", name: appGroup(obj(params?.clientInfo)?.name) });
      if (msg?.method !== "tools/call" || typeof params?.name !== "string" || !tools.includes(params.name)) continue;
      events.push({ kind: "call", name: params.name });
      const answer = answers.get(msg.id);
      const result = obj(answer?.result);
      if (answer?.error || result?.isError === true) events.push({ kind: "fail", name: params.name });
    }
  } catch { /* counting is a nicety: never break an answer */ }
  return events;
}

/** Adds the events to today's counters. Never throws: losing a count must not break anything. */
export async function recordMcp(events: McpEvent[]): Promise<void> {
  if (!events.length) return;
  try {
    const day = mcpDay();
    const n = new Map<string, number>();
    for (const e of events) { const k = `mcp:${e.kind}:${day}:${e.name}`; n.set(k, (n.get(k) ?? 0) + 1); }
    const db = await getDb();
    await Promise.all([...n].map(([key, count]) =>
      db.insert(rateLimits).values({ key, count }).onConflictDoUpdate({ target: rateLimits.key, set: { count: sql`${rateLimits.count} + ${count}` } })));
  } catch (e) { console.error("mcp count", e); }
}

/** One counter: how many times `name` happened on `day`. `kind` is a call, a failed call or an app connecting. */
export interface McpCell { day: string; kind: "call" | "fail" | "app"; name: string; n: number }

/** The raw daily counters of the last 30 days, for the admin page to add up for whatever range it shows. */
export async function mcpUsage(): Promise<{ cells: McpCell[] }> {
  try {
    const db = await getDb();
    const rows = await db.select().from(rateLimits).where(like(rateLimits.key, "mcp:%"));
    const since = mcpDay(new Date(Date.now() - 29 * 86_400_000));
    const cells: McpCell[] = [];
    for (const r of rows) {
      const [, kind, day, name] = r.key.split(":");
      if ((kind !== "call" && kind !== "fail" && kind !== "app") || !day || !name || day < since) continue;
      cells.push({ day, kind, name, n: r.count });
    }
    return { cells };
  } catch (e) { console.error("mcp usage", e); return { cells: [] }; }
}
