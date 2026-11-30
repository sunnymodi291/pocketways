import { fail, ok } from "@/lib/http";
import { runReminders } from "@/lib/reminder-job";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Called once a day by Vercel Cron (see vercel.json). Needs CRON_SECRET; Vercel sends it as a bearer token. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail(503, "CRON_SECRET is not set");
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return fail(401, "unauthorised");
  try {
    return ok(await runReminders());
  } catch (e) {
    console.error("reminder job failed", e);
    return fail(500, "job failed");
  }
}