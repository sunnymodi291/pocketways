import { timingSafeEqual } from "node:crypto";
import { alertAdmins } from "@/lib/alerts";
import { watchJourneys } from "@/lib/journey-alerts";
import { logError } from "@/lib/errors";
import { fail, ok } from "@/lib/http";
import { runFareTips } from "@/lib/fare-tip-job";
import { runReminders } from "@/lib/reminder-job";
import { sendDuePollResults } from "@/lib/poll-mail";
import { remindAdmins } from "@/lib/staff-mail";
import { isMondayIST, runAdminSummary, runWeeklyDigest } from "@/lib/weekly-jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Called once a day by Vercel Cron (see vercel.json). Needs CRON_SECRET; Vercel sends it as a bearer token. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail(503, "CRON_SECRET is not set");
  const given = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return fail(401, "unauthorised"); // same time whatever is guessed
  try {
    const result = await runReminders();
    const adminReminders = await remindAdmins().catch((e) => (console.error("admin reminder failed", e), 0)); // a failure here must not hide the traveller reminders
    const pollEmails = await sendDuePollResults().catch((e) => (console.error("poll results failed", e), 0)); // polls that ended by their deadline
    const tips = await runFareTips().catch((e) => (console.error("fare tips failed", e), null)); // must not hide the reminders
    // Mondays only (India time): each is safe to run twice, and a failure must not hide the reminders
    const weekly = isMondayIST()
      ? { digest: await runWeeklyDigest().catch((e) => (console.error("weekly digest failed", e), 0)), summary: await runAdminSummary().catch((e) => (console.error("admin summary failed", e), 0)) }
      : null;
    await watchJourneys(); // never throws: a drop in booking clicks or a repeated-click problem is emailed to the admins
    return ok({ ...result, adminReminders, pollEmails, tips, weekly });
  } catch (e) {
    console.error("reminder job failed", e);
    await logError("cron", e, "/api/cron/reminders");
    await alertAdmins("cron-failed", "The daily reminder job failed", "The daily job did not finish", ["Trip reminders and fare alerts may not have gone out today.", e instanceof Error ? e.message.slice(0, 300) : "Unknown error"], "/admin/errors");
    return fail(500, "job failed");
  }
}