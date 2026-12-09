import { sql } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { funnelEvents } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { breakdown, computeFunnel, histogram, type Visit } from "@/lib/funnel";
import { fail, ok } from "@/lib/http";
import { memo } from "@/lib/memo";
import { DEVICES, SOURCE_OK, STEPS } from "@/lib/source";

export const dynamic = "force-dynamic";
const DAY = 86_400;
const WINDOWS = [0, 60, 300, 1800];
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
const rowsOf = <T,>(r: unknown): T[] => (Array.isArray(r) ? r : (r as { rows: T[] }).rows) as T[];

/**
 * A funnel you define: ?steps=visit,trip,fare,book (2 to 6 events, in order), ?days=7|30|90, ?window=0|60|300|1800
 * (seconds from step 1 to finish; 0 is any time within the visit), narrowed by ?source= and ?device=, split by
 * ?by=source|device. Counts are per visit and respect the order of the steps. Admins only.
 */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  const q = new URL(req.url).searchParams;
  const days = [7, 30, 90].includes(Number(q.get("days"))) ? Number(q.get("days")) : 30;
  const asked = (q.get("steps") ?? "visit,trip,fare,book").split(",");
  const steps = [...new Set(asked)].filter((s) => (STEPS as readonly string[]).includes(s)).slice(0, 6);
  if (steps.length < 2) return fail(400, "A funnel needs at least two steps");
  const windowSecs = WINDOWS.includes(Number(q.get("window"))) ? Number(q.get("window")) : 0;
  const s = q.get("source") ?? "";
  const source = SOURCE_OK.test(s) ? s : "";
  const d = q.get("device") ?? "";
  const device = (DEVICES as readonly string[]).includes(d) ? d : "";
  const by = q.get("by") === "source" ? "source" : q.get("by") === "device" ? "device" : "";
  try {
    return ok(await memo(`admin:funnel:${days}:${steps}:${windowSecs}:${source}:${device}:${by}`, 30_000, () => build({ days, steps, windowSecs, source, device, by })));
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("funnel", e);
    return fail(500, `server error: ${e instanceof Error ? e.message.slice(0, 300) : "unknown"}`);
  }
}

async function build(o: { days: number; steps: string[]; windowSecs: number; source: string; device: string; by: "" | "source" | "device" }) {
  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  const from = now - o.days * DAY;
  const prev = from - o.days * DAY;
  const t = funnelEvents;
  const [evRaw, legacyRaw] = await Promise.all([
    // one row per visit and event: when, how many seconds into the visit, from where, on what screen
    db.execute(sql`select ${t.vid} as vid, ${t.step} as step, min(${t.at}) as at, min(coalesce(${t.secs}, 0)) as secs, max(${t.source}) as source, max(${t.device}) as device from ${t} where ${t.vid} is not null and ${t.at} >= ${prev} group by ${t.vid}, ${t.step} limit 120000`),
    db.execute(sql`select count(*)::int as n from ${t} where ${t.vid} is null and ${t.at} >= ${from}`),
  ]);

  const byId = new Map<string, Visit>();
  for (const r of rowsOf<{ vid: string; step: string; at: number | string; secs: number | string; source: string; device: string }>(evRaw)) {
    const secs = Number(r.secs), at = Number(r.at);
    const v = byId.get(r.vid) ?? { id: r.vid, start: at - secs, source: r.source, device: r.device, at: {} };
    v.at[r.step] = secs;
    v.start = Math.min(v.start, at - secs);
    byId.set(r.vid, v);
  }
  const all = [...byId.values()];
  const current = all.filter((v) => v.start >= from);
  const before = all.filter((v) => v.start < from);
  const keep = (v: Visit, skip?: "source" | "device") => (skip === "source" || !o.source || v.source === o.source) && (skip === "device" || !o.device || v.device === o.device);
  const mine = current.filter((v) => keep(v));
  const res = computeFunnel(mine, o.steps, o.windowSecs);
  const old = computeFunnel(before.filter((v) => keep(v)), o.steps, o.windowSecs);

  // day by day: visits that started the funnel that day, and how many finished
  const perDay = new Map<string, { started: number; done: number }>();
  for (const v of mine) {
    const n = res.reached.get(v.id) ?? 0;
    if (!n) continue;
    const k = dayKey(new Date(v.start * 1000));
    const e = perDay.get(k) ?? { started: 0, done: 0 };
    e.started++; if (n === o.steps.length) e.done++;
    perDay.set(k, e);
  }
  const daily: { day: string; started: number; done: number }[] = [];
  for (let i = o.days - 1; i >= 0; i--) { const k = dayKey(new Date((now - i * DAY) * 1000)); daily.push({ day: k, ...(perDay.get(k) ?? { started: 0, done: 0 }) }); }

  // the visits behind each number: who stopped at each step, and who finished (newest first)
  const brief = (v: Visit) => ({
    id: v.id, at: v.start, source: v.source, device: v.device, reached: res.reached.get(v.id) ?? 0,
    path: Object.entries(v.at).sort((a, b) => a[1] - b[1]).map(([e, secs]) => ({ e, secs })),
  });
  const newest = [...mine].sort((a, b) => b.start - a.start);
  const dropped: Record<number, ReturnType<typeof brief>[]> = {};
  for (let j = 1; j < o.steps.length; j++) dropped[j] = newest.filter((v) => res.reached.get(v.id) === j).slice(0, 25).map(brief);
  const converted = newest.filter((v) => res.reached.get(v.id) === o.steps.length).slice(0, 25).map(brief);

  const sourceCounts = new Map<string, number>();
  for (const v of current) if (keep(v, "source")) sourceCounts.set(v.source, (sourceCounts.get(v.source) ?? 0) + 1);

  return {
    days: o.days, steps: o.steps, window: o.windowSecs, source: o.source, device: o.device, by: o.by,
    result: { steps: res.steps, started: res.started, done: res.done, rate: res.rate, medianTotal: res.medianTotal },
    previous: { started: old.started, done: old.done, rate: old.rate },
    daily,
    histogram: histogram(res.totals),
    breakdown: o.by ? breakdown(current.filter((v) => keep(v, o.by as "source" | "device")), o.steps, o.windowSecs, o.by) : [],
    dropped, converted,
    sources: [...sourceCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k]) => k),
    visits: current.length,
    legacy: Number(rowsOf<{ n: number }>(legacyRaw)[0]?.n ?? 0),
  };
}
