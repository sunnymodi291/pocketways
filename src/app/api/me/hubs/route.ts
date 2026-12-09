import { auth } from "@/auth";
import { fail, handle, ok } from "@/lib/http";
import { listMyHubs } from "@/lib/hub-server";

export const dynamic = "force-dynamic";

/** The group trips this account started. */
export async function GET() {
  try {
    const u = (await auth())?.user;
    if (!u?.id) return fail(401, "sign in to see your group trips");
    return ok({ hubs: await listMyHubs(u.id) });
  } catch (e) {
    return handle(e);
  }
}
