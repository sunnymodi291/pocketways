import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pushSubs } from "@/db/schema";
import { allow } from "@/lib/rate-limit";
import { clientIp, fail, handle, ok, readJson } from "@/lib/http";
import { logPush, pushTo, pushToAdmins } from "@/lib/push-server";
import { pushOn } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Someone added the app to their home screen. Tells the admins, and, if this device has notifications on,
 * welcomes the person once. Anyone can call it, so it is rate limited and never sends more than once per device.
 */
export async function POST(req: Request) {
  try {
    if (!(await allow("push-installed", clientIp(req), 5, 86400))) return fail(429, "too many tries");
    const endpoint = (await readJson(req) as { endpoint?: unknown })?.endpoint;
    const db = await getDb();
    let welcomed = false;
    if (typeof endpoint === "string") {
      const [s] = await db.select().from(pushSubs).where(eq(pushSubs.endpoint, endpoint));
      if (s && !s.welcomed && (await pushOn("install"))) {
        await db.update(pushSubs).set({ welcomed: true }).where(eq(pushSubs.endpoint, endpoint));
        const payload = { title: "Pocketways is on your home screen", body: "We'll tell you about price drops and trip reminders here.", url: "/", tag: "installed" };
        const sent = await pushTo([s], payload);
        welcomed = sent > 0;
        await logPush({ kind: "welcome", payload, userId: s.userId, sent, total: 1 });
      }
    }
    const admins = await pushToAdmins({ title: "New app install", body: "Someone added Pocketways to their home screen.", url: "/admin", tag: "install" }, "install");
    return ok({ welcomed, admins });
  } catch (e) { return handle(e); }
}
