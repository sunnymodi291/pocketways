import { desc } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { catalogChanges } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Who changed what: per-editor totals and approval rates, review speed, and the latest requests. Admins only. */
export async function GET() {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const db = await getDb();
    const all = await db.select().from(catalogChanges).orderBy(desc(catalogChanges.created)).limit(2000);
    const by = new Map<string, { name: string; email: string; submitted: number; approved: number; rejected: number; waiting: number; last: number }>();
    const waits: number[] = [];
    for (const c of all) {
      const e = by.get(c.authorId) ?? { name: c.authorName, email: c.authorEmail, submitted: 0, approved: 0, rejected: 0, waiting: 0, last: 0 };
      e.submitted++;
      if (c.status === "approved") e.approved++;
      else if (c.status === "rejected") e.rejected++;
      else e.waiting++;
      e.last = Math.max(e.last, c.created);
      by.set(c.authorId, e);
      if (c.reviewed) waits.push(Math.max(0, c.reviewed - c.created));
    }
    waits.sort((a, b) => a - b);
    const total = { submitted: all.length, approved: all.filter((c) => c.status === "approved").length, rejected: all.filter((c) => c.status === "rejected").length, waiting: all.filter((c) => c.status === "pending").length };
    // changes sent per day, the last 14 days (India time is close enough for a chart), oldest first
    const dayKey = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
    const perDay = new Map<string, number>();
    for (const c of all) perDay.set(dayKey(c.created), (perDay.get(dayKey(c.created)) ?? 0) + 1);
    const daily = Array.from({ length: 14 }, (_, i) => { const k = dayKey(Math.floor(Date.now() / 1000) - (13 - i) * 86400); return { day: k, n: perDay.get(k) ?? 0 }; });
    return ok({
      total, daily,
      medianReviewSeconds: waits.length ? waits[Math.floor(waits.length / 2)] : null,
      editors: [...by.entries()].map(([id, e]) => ({ id, ...e })).sort((a, b) => b.submitted - a.submitted),
      recent: all.slice(0, 40).map((c) => {
        const d = c.data as Record<string, unknown>;
        return { id: c.id, kind: c.kind, item: String(c.kind === "vibe" ? d.label : d.name) || c.itemId, author: c.authorName || c.authorEmail, status: c.status, created: c.created, reviewedBy: c.reviewedBy, reviewed: c.reviewed, note: c.note };
      }),
    });
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error(e);
    return fail(500, "server error");
  }
}
