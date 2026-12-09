import { sql } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { behaviorEvents } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { fail, ok } from "@/lib/http";
import { memo } from "@/lib/memo";
import { DEVICES } from "@/lib/source";

export const dynamic = "force-dynamic";
const DAY = 86_400;
const rowsOf = <T,>(r: unknown): T[] => (Array.isArray(r) ? r : (r as { rows: T[] }).rows) as T[];

/**
 * Where people click on one page: ?path=/ &device=desktop|tablet|mobile &days=7|30|90. One spot per clicked element: the element's short path and where in it people click (thousandths of its width and height).
 * The page finds the element again in the preview and draws the dot on it, so it lines up on any screen size.
 * Also the pages that have click positions and what is clicked most on this one. Admins only.
 */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  const q = new URL(req.url).searchParams;
  const days = [7, 30].includes(Number(q.get("days"))) ? Number(q.get("days")) : 30;
  const d = q.get("device") ?? "desktop";
  const device = (DEVICES as readonly string[]).includes(d) ? d : "desktop";
  const raw = q.get("path") ?? "/";
  const shown = /^\/[a-zA-Z0-9/_:.-]{0,78}(#[a-z][a-z0-9-]{0,19})?$/.test(raw) ? raw : "/";
  // "/#results" means the page "/" and the screen marked data-view="results" inside it
  const [path, viewName] = shown.split("#");
  const view = viewName ? sql`${behaviorEvents.view} = ${viewName}` : sql`${behaviorEvents.view} is null`;
  try {
    return ok(await memo(`admin:heatmap:${days}:${device}:${shown}`, 30_000, async () => {
      const db = await getDb();
      const from = Math.floor(Date.now() / 1000) - days * DAY;
      const t = behaviorEvents;
      const [pagesRaw, cellsRaw, labelsRaw] = await Promise.all([
        db.execute(sql`select ${t.path} || coalesce('#' || ${t.view}, '') as path, count(*)::int as n from ${t} where ${t.k} in ('c','d') and ${t.sel} is not null and ${t.at} >= ${from} and ${t.device} = ${device} group by 1 order by n desc limit 20`),
        db.execute(sql`select ${t.sel} as sel, round(avg(${t.rx}))::int as rx, round(avg(${t.ry}))::int as ry, count(*)::int as n from ${t} where ${t.k} in ('c','d') and ${t.sel} is not null and ${t.rx} is not null and ${t.ry} is not null and ${t.at} >= ${from} and ${t.device} = ${device} and ${t.path} = ${path} and ${view} group by 1 order by n desc limit 150`),
        db.execute(sql`select ${t.k} as k, coalesce(${t.label}, '(unnamed)') as label, count(*)::int as n from ${t} where ${t.k} in ('c','d') and ${t.at} >= ${from} and ${t.device} = ${device} and ${t.path} = ${path} and ${view} group by 1, 2 order by n desc limit 12`),
      ]);
      const cells = rowsOf<{ sel: string; rx: number; ry: number; n: number }>(cellsRaw).map((c) => ({ sel: c.sel, rx: Number(c.rx), ry: Number(c.ry), n: Number(c.n) }));
      return {
        days, device, path: shown,
        pages: rowsOf<{ path: string; n: number }>(pagesRaw).map((p) => ({ path: p.path, n: Number(p.n) })),
        cells,
        total: cells.reduce((a, c) => a + c.n, 0),
        max: cells.reduce((a, c) => Math.max(a, c.n), 0),
        targets: rowsOf<{ k: string; label: string; n: number }>(labelsRaw).map((r) => ({ dead: r.k === "d", label: r.label, n: Number(r.n) })),
      };
    }));
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("heatmap", e);
    return fail(500, `server error: ${e instanceof Error ? e.message.slice(0, 300) : "unknown"}`);
  }
}
