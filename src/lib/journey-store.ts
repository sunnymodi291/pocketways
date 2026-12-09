import { eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/db";
import { behaviorEvents, funnelEvents, visitUsers } from "@/db/schema";

/**
 * Deletes everything recorded about one account: the visits linked to it, every page and click of those visits, anything
 * from the same device (by its random id) and the funnel steps. Used by "Erase" in the admin and when an account is deleted.
 * Never throws, so a failure here can never block an account deletion.
 */
export async function eraseJourneys(userId: string): Promise<{ events: number; links: number; steps: number }> {
  try {
    const db = await getDb();
    const mine = await db.select({ vid: visitUsers.vid }).from(visitUsers).where(eq(visitUsers.userId, userId)).limit(5000);
    const vids = mine.map((m) => m.vid);
    if (!vids.length) return { events: 0, links: 0, steps: 0 };
    const devices = await db.selectDistinct({ pid: behaviorEvents.pid }).from(behaviorEvents).where(inArray(behaviorEvents.vid, vids));
    const pids = devices.map((d) => d.pid).filter((p): p is string => !!p);
    const events = await db.delete(behaviorEvents).where(pids.length ? or(inArray(behaviorEvents.vid, vids), inArray(behaviorEvents.pid, pids)) : inArray(behaviorEvents.vid, vids)).returning({ id: behaviorEvents.id });
    const steps = await db.delete(funnelEvents).where(inArray(funnelEvents.vid, vids)).returning({ id: funnelEvents.id });
    const links = await db.delete(visitUsers).where(eq(visitUsers.userId, userId)).returning({ v: visitUsers.vid });
    return { events: events.length, links: links.length, steps: steps.length };
  } catch (e) {
    console.error("erase journeys", e);
    return { events: 0, links: 0, steps: 0 };
  }
}
