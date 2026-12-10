import { timingSafeEqual } from "node:crypto";
import { fail, ok } from "@/lib/http";
import { runScheduled } from "@/lib/push-schedule";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Sends the notifications admins scheduled that are now due. Vercel Cron calls it once a day; for exact times point an outside timer
 * (for example cron-job.org) at it every few minutes with the header `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail(503, "CRON_SECRET is not set");
  const given = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return fail(401, "unauthorised");
  try { return ok({ sent: await runScheduled() }); } catch (e) { console.error("scheduled job failed", e); return fail(500, "job failed"); }
}
