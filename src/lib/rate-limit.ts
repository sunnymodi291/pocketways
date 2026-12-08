import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimits } from "@/db/schema";

/**
 * A plain "at most N times per window" counter, kept in the rate_limits table (key "rl:what:who:window-number").
 * Returns true when this call is allowed. If the database can't be reached it allows the call, so a hiccup never
 * locks people out. Old counters are tiny and are swept now and then.
 */
export async function allow(what: string, who: string, max: number, windowSec = 3600): Promise<boolean> {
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
    return (r?.count ?? 1) <= max;
  } catch (e) {
    console.error("rate limit", e);
    return true;
  }
}

export const TOO_MANY = "too many requests, please wait a little and try again";
