import { auth } from "@/auth";
import { DbNotConfigured, getDb } from "@/db";
import { visitUsers } from "@/db/schema";
import { isBot } from "@/lib/bots";
import { clientIp, fail, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Links a visit to the signed-in account, so an admin can see what a given user did. The account comes from the session,
 * never from the request, so nobody can claim to be someone else. For visitors who are not signed in it does nothing.
 */
export async function POST(req: Request) {
  if (isBot(req.headers.get("user-agent"))) return ok({ identified: false });
  if (!(await allow("identify", clientIp(req), 60))) return fail(429, TOO_MANY);
  const b = (await req.json().catch(() => null)) as { vid?: unknown } | null;
  if (typeof b?.vid !== "string" || !/^[a-z0-9]{6,16}$/.test(b.vid)) return fail(400, "bad data");
  const id = (await auth())?.user?.id;
  if (!id) return ok({ identified: false });
  try {
    const db = await getDb();
    await db.insert(visitUsers).values({ vid: b.vid, userId: id, at: Math.floor(Date.now() / 1000) }).onConflictDoUpdate({ target: visitUsers.vid, set: { userId: id } });
    return ok({ identified: true });
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("identify", e);
    return fail(500, "server error");
  }
}
