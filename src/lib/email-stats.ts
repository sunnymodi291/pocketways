import { like, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimits } from "@/db/schema";
import { limit } from "./settings";

/**
 * How many emails the app sent each day, by kind. Kept as small counters in the rate_limits table
 * (key "email:sent:2026-12-07:fareAlert"), so no new table is needed. Counts only what this app sent.
 *
 * A "day" runs on Paris time, because that is when Brevo starts its daily allowance again (as far as we know;
 * check your Brevo plan page if the numbers look off by a few hours).
 */
export const mailDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
const key = (what: "sent" | "failed", day: string, kind: string) => `email:${what}:${day}:${kind}`;

/** Counts one send attempt. Never throws: losing a count must not lose an email. */
export async function recordEmail(kind: string, ok: boolean): Promise<void> {
  try {
    const db = await getDb();
    await db.insert(rateLimits).values({ key: key(ok ? "sent" : "failed", mailDay(), kind), count: 1 })
      .onConflictDoUpdate({ target: rateLimits.key, set: { count: sql`${rateLimits.count} + 1` } });
  } catch (e) { console.error("email count", e); }
}

/** Emails sent so far today. If it cannot be read, 0, so a database hiccup never blocks email. */
export async function sentToday(): Promise<number> {
  try {
    const db = await getDb();
    const [r] = await db.select({ n: sql<number>`coalesce(sum(${rateLimits.count}), 0)::int` }).from(rateLimits).where(like(rateLimits.key, `email:sent:${mailDay()}:%`));
    return Number(r?.n ?? 0);
  } catch { return 0; }
}

/** How many more emails may go out today under the admin's daily limit. */
export async function emailsLeft(): Promise<number> {
  const [cap, sent] = await Promise.all([limit("emailsPerDay"), sentToday()]);
  return Math.max(0, cap - sent);
}

export interface EmailUsage {
  day: string;
  limit: number;
  today: { sent: number; failed: number; byKind: Record<string, number> };
  /** newest first, only days with any activity, up to `days` days back */
  history: { day: string; sent: number; failed: number }[];
}

export async function emailUsage(days = 14): Promise<EmailUsage> {
  const day = mailDay();
  const cap = await limit("emailsPerDay");
  const out: EmailUsage = { day, limit: cap, today: { sent: 0, failed: 0, byKind: {} }, history: [] };
  try {
    const db = await getDb();
    const since = mailDay(new Date(Date.now() - (days - 1) * 86_400_000));
    const rows = await db.select().from(rateLimits).where(like(rateLimits.key, "email:%"));
    const perDay = new Map<string, { sent: number; failed: number }>();
    for (const r of rows) {
      const [, what, d, kind] = r.key.split(":");
      if ((what !== "sent" && what !== "failed") || !d || d < since) continue;
      const e = perDay.get(d) ?? { sent: 0, failed: 0 };
      e[what] += r.count;
      perDay.set(d, e);
      if (d === day) {
        out.today[what] += r.count;
        if (what === "sent") out.today.byKind[kind] = (out.today.byKind[kind] ?? 0) + r.count;
      }
    }
    out.history = [...perDay.entries()].map(([d, v]) => ({ day: d, ...v })).sort((a, b) => b.day.localeCompare(a.day));
  } catch (e) { console.error("email usage", e); }
  return out;
}
