import { auth } from "@/auth";
import { fail, handle, ok, readJson } from "@/lib/http";
import { deleteComment, setStatus } from "@/lib/trip-social";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string; cid: string }> };

const cidOf = (s: string) => (/^\d{1,9}$/.test(s) ? Number(s) : null);

/** The author, or the trip owner, removes a comment. */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const { id, cid } = await ctx.params;
    const userId = (await auth())?.user?.id;
    if (!userId) return fail(401, "sign in required");
    const n = cidOf(cid);
    if (n === null) return fail(404, "comment not found");
    return ok(await deleteComment(id, n, userId));
  } catch (e) { return handle(e); }
}

/** Body: { status: "open" | "done" }. Trip owner only. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { id, cid } = await ctx.params;
    const userId = (await auth())?.user?.id;
    if (!userId) return fail(401, "sign in required");
    const n = cidOf(cid);
    if (n === null) return fail(404, "comment not found");
    const b = (await readJson(req)) as { status?: unknown };
    return ok(await setStatus(id, n, b.status, userId));
  } catch (e) { return handle(e); }
}
