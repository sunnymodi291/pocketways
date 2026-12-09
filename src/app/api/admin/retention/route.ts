import { and, gte, isNotNull } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { behaviorEvents } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { fail, ok } from "@/lib/http";
import { LEGAL } from "@/lib/legal-config";
import { memo } from "@/lib/memo";
import { retention, type Row } from "@/lib/retention";

export const dynamic = "force-dynamic";
const DAY = 86_400;
const WEEKS = Math.ceil(LEGAL.visitRetentionDays / 7) + 1; // the weeks the kept data can span

/**
 * Retention and cohorts over the retention period (recorded clicks are kept for LEGAL.visitRetentionDays days). Only devices that pressed Allow have the random
 * id this needs, so it describes those people, not every visitor. Admins only.
 */
export async function GET() {
  if (!(await adminId())) return fail(404, "not found");
  try {
    return ok(await memo("admin:retention", 60_000, async () => {
      const db = await getDb();
      const now = Math.floor(Date.now() / 1000);
      const rows = await db.select({ pid: behaviorEvents.pid, vid: behaviorEvents.vid, at: behaviorEvents.at, k: behaviorEvents.k }).from(behaviorEvents).where(and(isNotNull(behaviorEvents.pid), gte(behaviorEvents.at, now - LEGAL.visitRetentionDays * DAY))).limit(120_000);
      return { ...retention(rows.map((r) => ({ pid: r.pid as string, vid: r.vid, at: r.at, k: r.k as Row["k"] })), now, WEEKS), capped: rows.length >= 120_000 };
    }));
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("retention", e);
    return fail(500, `server error: ${e instanceof Error ? e.message.slice(0, 300) : "unknown"}`);
  }
}
