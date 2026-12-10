import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { authUsers, errorLog, fareHistory, pushSubs, reminders, sharedTrips } from "@/db/schema";
import { adminEmailList } from "./admin-emails";
import { SITE, layout, sendEmail } from "./email";
import { emailsLeft } from "./email-stats";
import { ensureCatalog } from "./catalog-server";
import { IATA, MONTHS, destOf, fmt, originOf } from "./engine";
import { allow } from "./rate-limit";
import { addDaysStr, diffDays, todayIST } from "./reminder-dates";
import { firstName, niceDate } from "./reminder-emails";
import { emailOn } from "./settings";
import { unsubscribeUrl } from "./unsubscribe";

/** True on Mondays in India. The weekly emails are sent by the daily job, only on this day. */
export const isMondayIST = () => new Date(todayIST() + "T12:00:00Z").getUTCDay() === 1;

/**
 * The weekly digest: for each person with a fare alert or a trip reminder, how their fares moved and what is coming up.
 * Only people with something to say get one, and nobody gets two in a week. Returns how many were sent.
 */
export async function runWeeklyDigest(): Promise<number> {
  if (!(await emailOn("weeklyDigest"))) return 0;
  await ensureCatalog();
  const db = await getDb();
  const today = todayIST();
  const rows = await db
    .select({ r: reminders, email: authUsers.email, name: authUsers.name })
    .from(reminders).innerJoin(authUsers, eq(authUsers.id, reminders.userId))
    .orderBy(reminders.userId).limit(1500);
  const byUser = new Map<string, { email: string; name: string | null; items: typeof rows }>();
  for (const x of rows) {
    if (!x.email) continue;
    const g = byUser.get(x.r.userId) ?? { email: x.email, name: x.name, items: [] };
    g.items.push(x);
    byUser.set(x.r.userId, g);
  }
  const since = addDaysStr(today, -30);
  let sent = 0;
  for (const [userId, g] of byUser) {
    if ((await emailsLeft()) <= 0) break; // what is left goes out next week, not tomorrow
    const lines: [string, string][] = [];
    for (const { r } of g.items) {
      const d = destOf(r.destId), o = originOf(r.fromId);
      if (!d || !o) continue;
      if (r.kind === "trip" && r.startDate && r.days) {
        const until = diffDays(r.startDate, today);
        if (until >= 0 && until <= 30) lines.push([`${d.name} trip`, `${niceDate(r.startDate)} · ${until === 0 ? "today" : until === 1 ? "tomorrow" : `in ${until} days`}`]);
      } else if (r.kind === "fare" && r.month && r.threshold && IATA[r.fromId] && IATA[r.destId]) {
        const year = Number(today.slice(0, 4)) + (r.month < Number(today.slice(5, 7)) ? 1 : 0);
        const pts = await db.select({ day: fareHistory.day, price: fareHistory.price }).from(fareHistory)
          .where(and(eq(fareHistory.fromId, IATA[r.fromId]), eq(fareHistory.toId, IATA[r.destId]), eq(fareHistory.month, `${year}-${String(r.month).padStart(2, "0")}`), gte(fareHistory.day, since)))
          .orderBy(desc(fareHistory.day));
        const label = `${o.name} to ${d.name}, ${MONTHS[r.month - 1]}`;
        if (!pts.length) { lines.push([label, `no fare seen yet · alert at ${fmt(r.threshold)}`]); continue; }
        const now = pts[0].price, low = Math.min(...pts.map((p) => p.price));
        const trend = pts.length > 1 ? (now < pts[pts.length - 1].price ? "down" : now > pts[pts.length - 1].price ? "up" : "flat") : "";
        lines.push([label, `${fmt(now)} now${trend ? `, ${trend} over the month` : ""} · lowest ${fmt(low)} · alert at ${fmt(r.threshold)}`]);
      }
    }
    if (!lines.length) continue; // nothing to say this week
    if (!(await allow("digest", userId, 1, 6 * 86400))) continue; // already sent this week
    const m = layout({
      preheader: lines[0][0] + ": " + lines[0][1],
      eyebrow: "Your week",
      heading: "Your trips and fares this week",
      name: firstName(g.name),
      intro: ["Here is where your fare alerts and upcoming trips stand. We only email you when there is something to show."],
      blocks: [{ type: "summary", rows: lines.slice(0, 12) }],
      cta: { label: "Open your reminders", href: `${SITE}/account` },
      unsubscribe: unsubscribeUrl(userId),
    });
    if (await sendEmail({ to: g.email, subject: "Your Pocketways week: fares and trips", ...m }, "weeklyDigest")) sent++;
  }
  return sent;
}

/** One email a week to the owners: how the site did in the last seven days. Returns how many were sent. */
export async function runAdminSummary(): Promise<number> {
  if (!(await emailOn("adminAlerts"))) return 0;
  if (!(await allow("admin-summary", "all", 1, 6 * 86400))) return 0;
  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  const wk = now - 7 * 86400;
  const [[users], [newUsers], [alerts], [devices], [shares], [errs]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(authUsers),
    db.select({ n: sql<number>`count(*)::int` }).from(authUsers).where(sql`${authUsers.createdAt} >= now() - interval '7 days'`),
    db.select({ n: sql<number>`count(*)::int` }).from(reminders).where(gte(reminders.created, wk)),
    db.select({ n: sql<number>`count(*)::int` }).from(pushSubs).where(gte(pushSubs.created, wk)),
    db.select({ n: sql<number>`count(*)::int` }).from(sharedTrips).where(gte(sharedTrips.created, wk)),
    db.select({ n: sql<number>`count(*)::int` }).from(errorLog).where(and(gte(errorLog.last, wk), eq(errorLog.resolved, false))),
  ]);
  const to = adminEmailList();
  if (!to.length) return 0;
  const m = layout({
    preheader: `${newUsers.n} new people this week, ${users.n} in all.`,
    eyebrow: "Weekly summary",
    heading: "Pocketways this week",
    intro: ["How the site did over the last seven days."],
    blocks: [
      { type: "summary", rows: [["People", `${users.n} in all, ${newUsers.n} new`], ["Reminders and alerts set", String(alerts.n)], ["Devices with notifications on", `${devices.n} new`], ["Trips shared", String(shares.n)], ["Open errors seen", String(errs.n)]] },
      ...(errs.n ? [{ type: "note" as const, tone: "warn" as const, text: `${errs.n} unresolved ${errs.n === 1 ? "error was" : "errors were"} seen this week. Worth a look.` }] : []),
    ],
    cta: { label: "Open the dashboard", href: `${SITE}/admin` },
    footer: "This is a message about the Pocketways admin team.",
  });
  const sent = await Promise.all(to.map((t) => sendEmail({ to: t, subject: "Pocketways weekly summary", ...m }, "adminAlerts").catch(() => false)));
  return sent.filter(Boolean).length;
}
