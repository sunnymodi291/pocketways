import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { getDb } from "@/db";
import { pushSubs } from "@/db/schema";
import { allow } from "@/lib/rate-limit";
import { clientIp, fail, handle, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const clean = (b: unknown) => {
  const s = (b as { sub?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } })?.sub;
  const endpoint = typeof s?.endpoint === "string" ? s.endpoint : "";
  const p256dh = typeof s?.keys?.p256dh === "string" ? s.keys.p256dh : "";
  const a = typeof s?.keys?.auth === "string" ? s.keys.auth : "";
  if (!/^https:\/\/[^\s]{8,600}$/.test(endpoint) || !/^[\w-]{80,100}$/.test(p256dh) || !/^[\w-]{20,30}$/.test(a)) return null;
  return { endpoint, p256dh, auth: a };
};

/** Save this device for notifications. Signed-in people are linked to their account so alerts can reach every device. */
export async function POST(req: Request) {
  try {
    if (!(await allow("push-sub", clientIp(req), 30))) return fail(429, "too many tries");
    const s = clean(await readJson(req));
    if (!s) return fail(400, "bad subscription");
    const userId = (await auth())?.user?.id ?? null;
    const db = await getDb();
    const ua = (req.headers.get("user-agent") ?? "").slice(0, 200);
    await db.insert(pushSubs).values({ ...s, userId, ua, created: Math.floor(Date.now() / 1000) })
      .onConflictDoUpdate({ target: pushSubs.endpoint, set: { p256dh: s.p256dh, auth: s.auth, ua, ...(userId ? { userId } : {}) } });
    return ok({ on: true });
  } catch (e) { return handle(e); }
}

export async function DELETE(req: Request) {
  try {
    if (!(await allow("push-sub", clientIp(req), 30))) return fail(429, "too many tries");
    const endpoint = (await readJson(req) as { endpoint?: unknown })?.endpoint;
    if (typeof endpoint !== "string") return fail(400, "bad request");
    const db = await getDb();
    await db.delete(pushSubs).where(eq(pushSubs.endpoint, endpoint));
    return ok({ on: false });
  } catch (e) { return handle(e); }
}
