import { auth } from "@/auth";
import { fail, handle, ok, readJson } from "@/lib/http";
import { createHub } from "@/lib/hub-server";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Starts a group trip. Needs an account; the friends who vote do not. */
export async function POST(req: Request) {
  try {
    const u = (await auth())?.user;
    if (!u?.id) return fail(401, "sign in to plan a group trip");
    if (!(await allow("hubnew", u.id, 20))) return fail(429, TOO_MANY);
    return ok(await createHub(await readJson(req), u.id), 201);
  } catch (e) {
    return handle(e);
  }
}
