import { auth } from "@/auth";
import { clientIp, fail, handle, ok, readJson } from "@/lib/http";
import { createPack } from "@/lib/pack-server";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Shares a packing list: returns the id for the link. Signed-in people only. */
export async function POST(req: Request) {
  try {
    const u = (await auth())?.user;
    if (!u?.id) return fail(401, "sign in to share a packing list");
    if (!(await allow("packnew", u.id, 20))) return fail(429, TOO_MANY);
    return ok(await createPack(await readJson(req), u.id), 201);
  } catch (e) {
    return handle(e);
  }
}
