import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLog, behaviorEvents, funnelEvents } from "@/db/schema";
import { alertAdmins } from "./alerts";
import { analyze, type Ev } from "./journey";

const DAY = 86_400;
export const REVEAL_ACTIONS = ["Revealed a user in journeys", "Viewed a signed-in visit"];
/** How many reveals by one admin in an hour is unusual enough to warn the others about. */
export const REVEAL_ALERT_AT = 15;

/** Called after an admin reveals someone: when one admin has revealed a lot in the last hour, the admins are told (once a day per admin). Never throws. */
export async function watchReveals(actor: string): Promise<void> {
  try {
    const db = await getDb();
    const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(auditLog).where(and(eq(auditLog.actor, actor), gte(auditLog.at, Math.floor(Date.now() / 1000) - 3600), inArray(auditLog.action, REVEAL_ACTIONS)));
    if (Number(r?.n ?? 0) >= REVEAL_ALERT_AT) {
      await alertAdmins(`reveals:${actor}`, "Unusual number of people revealed in User journeys", "Many people were revealed in an hour", [`${actor} revealed ${r.n} people or signed-in visits in the last hour. If that was not you or the team, check the audit log and sign out any session you do not recognise.`], "/admin/audit-log");
    }
  } catch (e) {
    console.error("reveal alert", e);
  }
}

/**
 * Run once a day: tells the admins when the share of visits that click Book fell by more than half against the week
 * before, and when people click the same thing over and over (a sign it looks broken). Each is at most one email a day.
 */
export async function watchJourneys(): Promise<void> {
  try {
    const db = await getDb();
    const now = Math.floor(Date.now() / 1000);

    const rows = await db.select({ step: funnelEvents.step, cur: sql<boolean>`${funnelEvents.at} >= ${now - 7 * DAY}`, n: sql<number>`count(*)::int` }).from(funnelEvents).where(and(gte(funnelEvents.at, now - 14 * DAY), inArray(funnelEvents.step, ["visit", "book"]))).groupBy(funnelEvents.step, sql`2`);
    const get = (step: string, cur: boolean) => Number(rows.find((r) => r.step === step && !!r.cur === cur)?.n ?? 0);
    const [v1, b1, v0, b0] = [get("visit", true), get("book", true), get("visit", false), get("book", false)];
    if (v0 >= 50 && v1 >= 30 && b0 > 0) {
      const before = (b0 / v0) * 100, after = (b1 / v1) * 100;
      if (after < before / 2) {
        await alertAdmins("conversion-drop", "Fewer visits are clicking Book", "Booking clicks dropped", [`${after.toFixed(1)}% of visits clicked Book in the last 7 days, down from ${before.toFixed(1)}% the week before (${b1} of ${v1} against ${b0} of ${v0}).`, "Something may be broken or confusing. User journeys shows where people leave."], "/admin/journeys");
      }
    }

    const evs = await db.select().from(behaviorEvents).where(gte(behaviorEvents.at, now - DAY)).limit(20_000);
    const j = analyze(evs.map((r): Ev => ({ vid: r.vid, at: r.at, secs: r.secs, k: r.k as Ev["k"], path: r.path, label: r.label, device: r.device })));
    const top = j.rage[0];
    if (top && top.n >= 5) {
      await alertAdmins("rage-click", "People keep clicking something that is not working", "Repeated clicks on one control", [`In the last day, ${top.n} visits clicked "${top.label}" again and again on ${top.path === "/" ? "the home page" : top.path}. It may look broken or feel slow.`], "/admin/journeys");
    }
  } catch (e) {
    console.error("journey alerts", e);
  }
}
