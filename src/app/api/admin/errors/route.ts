import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { errorDaily, errorLog } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { actorEmail, audit } from "@/lib/audit";
import { fail, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

/** An error that has not happened again for this long is taken to be fixed. It reopens by itself if it comes back. */
const AUTO_FIX_DAYS = 3;

/** The errors, newest first, plus how many are still open. Admins only. `?count=1` returns just the open count. */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const db = await getDb();
    await db.update(errorLog).set({ resolved: true }).where(and(eq(errorLog.resolved, false), lt(errorLog.last, Math.floor(Date.now() / 1000) - AUTO_FIX_DAYS * 86_400)));
    if (new URL(req.url).searchParams.get("count")) {
      const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(errorLog).where(eq(errorLog.resolved, false));
      return ok({ open: Number(r?.n ?? 0) });
    }
    const rows = await db.select().from(errorLog).orderBy(desc(errorLog.last)).limit(200);
    const since = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() - 29 * 86_400_000));
    const daily = await db.select({ fp: errorDaily.fp, day: errorDaily.day, n: errorDaily.count }).from(errorDaily).where(gte(errorDaily.day, since));
    if (Math.random() < 0.02) await db.delete(errorDaily).where(lt(errorDaily.day, new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() - 60 * 86_400_000))));
    return ok({ rows, daily, sample: SAMPLE_OK });
  } catch (e) {
    console.error("errors list", e);
    return fail(500, "server error");
  }
}

const SAMPLE_OK = process.env.NODE_ENV !== "production" || process.env.ERROR_LOG_DEV === "1";

/** Fills the list with made-up errors and a history, to see how the page looks. Only off a live site. Admins only. */
export async function POST() {
  if (!(await adminId())) return fail(404, "not found");
  if (!SAMPLE_OK) return fail(404, "not found");
  try {
    const db = await getDb();
    const now = Math.floor(Date.now() / 1000);
    const dayKey = (ago: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() - ago * 86_400_000));
    const samples = [
      { source: "api", message: "[Sample] Error: connect ETIMEDOUT while saving a shared trip", path: "/api/trips/share", stack: "Error: connect ETIMEDOUT\n    at saveTrip (src/lib/trips.ts:42:11)\n    at POST (src/app/api/trips/share/route.ts:18:9)", hits: [0, 0, 1, 2, 0, 3, 1, 0, 0, 2, 4, 1, 0, 2], resolved: false },
      { source: "browser", message: "[Sample] TypeError: Cannot read properties of undefined (reading 'price')", path: "/", stack: "TypeError: Cannot read properties of undefined (reading 'price')\n    at fmt (results-panel.tsx:88:20)", hits: [3, 5, 2, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], resolved: false },
      { source: "travelpayouts", message: "[Sample] Travelpayouts did not answer the fare request", path: "/api/fare", stack: "", hits: [0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 0], resolved: false },
      { source: "cron", message: "[Sample] Error: Brevo returned 401 while sending reminders", path: "/api/cron/reminders", stack: "Error: Brevo returned 401\n    at sendEmail (src/lib/email.ts:36:5)", hits: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0], resolved: true },
      { source: "server", message: "[Sample] Error: Dynamic server usage on /guides/goa", path: "/guides/goa", stack: "", hits: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], resolved: true },
    ];
    for (const [i, x] of samples.entries()) {
      const fp = "sample-" + (i + 1);
      const days = x.hits.map((n, k) => ({ n, ago: x.hits.length - 1 - k })).filter((d) => d.n > 0);
      const total = days.reduce((a, d) => a + d.n, 0) || 1;
      const first = days.length ? now - Math.max(...days.map((d) => d.ago)) * 86_400 - 3600 : now - 20 * 86_400;
      const last = days.length ? now - Math.min(...days.map((d) => d.ago)) * 86_400 - 600 : now - 5 * 86_400;
      await db.insert(errorLog).values({ fp, source: x.source, message: x.message, stack: x.stack, path: x.path, first, last, count: total, resolved: x.resolved })
        .onConflictDoUpdate({ target: errorLog.fp, set: { count: total, first, last, resolved: x.resolved } });
      await db.delete(errorDaily).where(eq(errorDaily.fp, fp));
      if (days.length) await db.insert(errorDaily).values(days.map((d) => ({ fp, day: dayKey(d.ago), count: d.n })));
    }
    return ok({ added: samples.length });
  } catch (e) {
    console.error("errors sample", e);
    return fail(500, "server error");
  }
}

/** Marks one error fixed ({id, resolved}) or every open one fixed ({all: true}). */
export async function PATCH(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const b = (await readJson(req)) as { id?: unknown; resolved?: unknown; all?: unknown };
    const db = await getDb();
    if (b.all === true) await db.update(errorLog).set({ resolved: true }).where(eq(errorLog.resolved, false));
    else if (typeof b.id === "number") await db.update(errorLog).set({ resolved: b.resolved !== false }).where(eq(errorLog.id, b.id));
    else return fail(400, "bad data");
    return ok({ done: true });
  } catch (e) {
    console.error("errors update", e);
    return fail(500, "server error");
  }
}

/** Deletes the whole error list. The deletion is written to the audit log. */
export async function DELETE() {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const db = await getDb();
    const rows = await db.select({ id: errorLog.id }).from(errorLog);
    await db.delete(errorLog);
    await db.delete(errorDaily);
    await audit(await actorEmail(), "Error list deleted", `${rows.length} ${rows.length === 1 ? "error" : "errors"} removed`);
    return ok({ cleared: rows.length });
  } catch (e) {
    console.error("errors clear", e);
    return fail(500, "server error");
  }
}
