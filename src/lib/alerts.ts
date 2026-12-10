import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimits } from "@/db/schema";
import { allAdminEmails } from "./staff-roles";
import { SITE, layout, sendEmail } from "./email";
import { emailsLeft, mailDay, sentToday } from "./email-stats";
import { limit } from "./settings";

/**
 * Emails the admins about trouble, at most once a day for each `key` (so a problem that keeps happening is one email,
 * not hundreds). Uses the "Alerts to admins" switch in Settings. Never throws.
 */
export async function alertAdmins(key: string, subject: string, heading: string, lines: string[], page = "/admin"): Promise<void> {
  try {
    const to = await allAdminEmails();
    if (!to.length) return;
    const db = await getDb();
    const rows = await db
      .insert(rateLimits)
      .values({ key: `alert:${mailDay()}:${key}`, count: 1 })
      .onConflictDoNothing()
      .returning({ key: rateLimits.key });
    if (!rows.length) return; // already told them today
    if (Math.random() < 0.05) {
      await db.delete(rateLimits).where(sql`${rateLimits.key} like 'alert:%' and split_part(${rateLimits.key}, ':', 2) < ${mailDay(new Date(Date.now() - 3 * 86_400_000))}`);
    }
    const m = layout({
      preheader: lines[0] ?? heading,
      eyebrow: "Needs a look",
      heading,
      intro: lines,
      cta: { label: "Open the admin", href: `${SITE}${page}` },
      footer: "This is a message about the Pocketways admin team. You get each kind of alert at most once a day.",
    });
    await Promise.all(to.map((t) => sendEmail({ to: t, subject, ...m }, "adminAlerts").catch(() => false)));
  } catch (e) {
    console.error("alert", e);
  }
}

/** Called after an email goes out: warns the admins once a day when 80% of the daily email limit is used. */
export async function watchEmailCap(): Promise<void> {
  try {
    const [cap, sent] = await Promise.all([limit("emailsPerDay"), sentToday()]);
    if (cap > 0 && sent >= Math.ceil(cap * 0.8)) {
      const left = await emailsLeft();
      await alertAdmins(
        "email-cap",
        `Emails are at ${Math.round((sent / cap) * 100)}% of today's limit`,
        "Today's email limit is nearly used",
        [`${sent} of ${cap} emails have gone out today and ${left} are left. When the limit is reached, reminders and alerts wait until tomorrow.`],
        "/admin/analytics",
      );
    }
  } catch (e) {
    console.error("email cap alert", e);
  }
}
