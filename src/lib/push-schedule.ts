import { eq, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { pushScheduled } from "@/db/schema";
import { audit } from "./audit";
import { devicesFor, pushLogged, type Audience } from "./push-server";
import { getSettings } from "./settings";
import { pushConfigured } from "./webpush";

/** Notifications written ahead of time are sent by this. Admins' limits were already counted when each one was scheduled. */
export const MAX_PENDING = 25;
export const MIN_AHEAD = 60; // seconds
export const MAX_AHEAD = 60 * 86400;

/**
 * Sends every scheduled notification that is due. Safe to call from several places at once (the daily job, an outside timer,
 * an admin opening the page): each one is claimed by deleting it first, so it goes out once. Returns how many were sent.
 */
export async function runScheduled(): Promise<number> {
  if (!pushConfigured()) return 0;
  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  const due = await db.delete(pushScheduled).where(lte(pushScheduled.at, now)).returning();
  if (!due.length) return 0;
  const on = !!(await getSettings())["push.all"];
  let n = 0;
  for (const s of due) {
    if (!on) { await audit(s.by, "scheduled notification not sent", `"${s.title}": notifications were switched off`).catch(() => {}); continue; }
    try {
      const subs = await devicesFor(s.audience as Audience, s.userId ?? "", s.userId ?? undefined);
      const sent = await pushLogged(subs, { title: s.title, body: s.body, url: s.url, tag: s.audience === "all" ? "broadcast" : "admin-direct" }, { kind: "manual", userId: s.audience === "me" || s.audience === "user" ? s.userId : null, target: s.target, by: s.by });
      await audit(s.by, "sent a scheduled notification", `to ${s.target || s.audience}: "${s.title}", reached ${sent} of ${subs.length} devices`).catch(() => {});
      n++;
    } catch (e) { console.error("scheduled push", e); }
  }
  return n;
}

export const cancelScheduled = async (id: number) => {
  const db = await getDb();
  const [r] = await db.delete(pushScheduled).where(eq(pushScheduled.id, id)).returning();
  return r ?? null;
};
