import { auth } from "@/auth";
import { clientIp, fail, handle, ok, readJson } from "@/lib/http";
import { HUB_VOTER } from "@/lib/hub";
import { deleteHub, getHub, patchHub } from "@/lib/hub-server";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Anyone with the link can look (?voter= adds that person's own vote). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const v = new URL(req.url).searchParams.get("voter");
    return ok(await getHub(id, (await auth())?.user?.id ?? null, v && HUB_VOTER.test(v) ? v : null));
  } catch (e) {
    return handle(e);
  }
}

/** The organiser: lock the place or dates, rename, start the packing list or cost sheet. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const u = (await auth())?.user;
    if (!u?.id) return fail(401, "sign in to change the trip");
    const [ok_, { id }, body] = await Promise.all([allow("hubedit", u.id, 120), params, readJson(req)]);
    if (!ok_) return fail(429, TOO_MANY);
    return ok(await patchHub(id, body, { id: u.id, name: u.name ?? null }, clientIp(req)));
  } catch (e) {
    return handle(e);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const u = (await auth())?.user;
    if (!u?.id) return fail(401, "sign in to delete the trip");
    const { id } = await params;
    return ok(await deleteHub(id, { id: u.id, name: u.name ?? null }));
  } catch (e) {
    return handle(e);
  }
}
