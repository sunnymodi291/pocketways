import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimits } from "@/db/schema";

/**
 * A plain "at most N times per window" counter, kept in the rate_limits table (key "rl:what:who:window-number").
 * Returns true when this call is allowed. If the database can't be reached it allows the call, so a hiccup never
 * locks people out. Old counters are tiny and are swept now and then.
 */
export async function allow(what: string, who: string, max: number, windowSec = 3600): Promise<boolean> {
  return (await allowLeft(what, who, max, windowSec)).ok;
}

/** Like allow, and also says how many calls are left in this window (0 when the limit is reached). */
export async function allowLeft(what: string, who: string, max: number, windowSec = 3600): Promise<{ ok: boolean; left: number }> {
  try {
    const db = await getDb();
    const slot = Math.floor(Date.now() / 1000 / windowSec);
    const [r] = await db
      .insert(rateLimits)
      .values({ key: `rl:${what}:${who}:${slot}`, count: 1 })
      .onConflictDoUpdate({ target: rateLimits.key, set: { count: sql`${rateLimits.count} + 1` } })
      .returning({ count: rateLimits.count });
    if (Math.random() < 0.01) {
      // forget counters from windows that are over (a different, older slot number)
      await db.delete(rateLimits).where(sql`${rateLimits.key} like 'rl:%' and split_part(${rateLimits.key}, ':', 4)::bigint < ${slot - 1}`);
    }
    const n = r?.count ?? 1;
    return { ok: n <= max, left: Math.max(0, max - n) };
  } catch (e) {
    console.error("rate limit", e);
    return { ok: true, left: max };
  }
}

/** How many calls are left in this window, without using one. */
export async function peekLeft(what: string, who: string, max: number, windowSec = 3600): Promise<number> {
  try {
    const db = await getDb();
    const slot = Math.floor(Date.now() / 1000 / windowSec);
    const [r] = await db.select({ count: rateLimits.count }).from(rateLimits).where(sql`${rateLimits.key} = ${`rl:${what}:${who}:${slot}`}`).limit(1);
    return Math.max(0, max - (r?.count ?? 0));
  } catch { return max; }
}

export const TOO_MANY = "too many requests, please wait a little and try again";
