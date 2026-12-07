import { auth } from "@/auth";
import { fail, handle, ok, readJson } from "@/lib/http";
import { featureOff } from "@/lib/settings";
import { addComment, loadSocial } from "@/lib/trip-social";

export const dynamic = "force-dynamic";

/** Comments, suggestions and reaction totals. Open to everyone; the viewer's own bits show when signed in. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const s = await auth().catch(() => null);
    return ok(await loadSocial(id, s?.user?.id ?? null));
  } catch (e) { return handle(e); }
}

/** Body: { body, kind?: "comment" | "suggestion", day?: number }. Signed-in users only. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const s = await auth();
    if (!s?.user?.id) return fail(401, "sign in required");
    const off = await featureOff("comments");
    if (off) return fail(off.status, off.error);
    return ok(await addComment(id, await readJson(req), { id: s.user.id, name: s.user.name ?? null }), 201);
  } catch (e) { return handle(e); }
}
