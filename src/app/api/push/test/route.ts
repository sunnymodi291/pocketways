import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pushSubs } from "@/db/schema";
import { allow } from "@/lib/rate-limit";
import { clientIp, fail, handle, ok, readJson } from "@/lib/http";
import { sendPush } from "@/lib/webpush";

export const dynamic = "force-dynamic";

/** Sends one test notification to the device that asks, so people can check it works. */
export async function POST(req: Request) {
  try {
    if (!(await allow("push-test", clientIp(req), 10))) return fail(429, "too many tests, try again later");
    const endpoint = (await readJson(req) as { endpoint?: unknown })?.endpoint;
    if (typeof endpoint !== "string") return fail(400, "bad request");
    const db = await getDb();
    const [s] = await db.select().from(pushSubs).where(eq(pushSubs.endpoint, endpoint));
    if (!s) return fail(404, "this device is not set up for notifications");
    const r = await sendPush(s, { title: "Test notification", body: "Notifications work on this device.", url: "/", tag: "test" });
    if (r === "gone") { await db.delete(pushSubs).where(eq(pushSubs.endpoint, endpoint)); return fail(410, "this device stopped accepting notifications"); }
    return r === "sent" ? ok({ sent: true }) : fail(502, "the push service did not accept it");
  } catch (e) { return handle(e); }
}
