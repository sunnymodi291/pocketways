import { alertAdmins } from "@/lib/alerts";
import { logError } from "@/lib/errors";
import { fail, ok } from "@/lib/http";
import { runReminders } from "@/lib/reminder-job";
import { sendDuePollResults } from "@/lib/poll-mail";
import { remindAdmins } from "@/lib/staff-mail";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Called once a day by Vercel Cron (see vercel.json). Needs CRON_SECRET; Vercel sends it as a bearer token. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail(503, "CRON_SECRET is not set");
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return fail(401, "unauthorised");
  try {
    const result = await runReminders();
    const adminReminders = await remindAdmins().catch((e) => (console.error("admin reminder failed", e), 0)); // a failure here must not hide the traveller reminders
    const pollEmails = await sendDuePollResults().catch((e) => (console.error("poll results failed", e), 0)); // polls that ended by their deadline
    return ok({ ...result, adminReminders, pollEmails });
  } catch (e) {
    console.error("reminder job failed", e);
    await logError("cron", e, "/api/cron/reminders");
    await alertAdmins("cron-failed", "The daily reminder job failed", "The daily job did not finish", ["Trip reminders and fare alerts may not have gone out today.", e instanceof Error ? e.message.slice(0, 300) : "Unknown error"], "/admin/errors");
    return fail(500, "job failed");
  }
}