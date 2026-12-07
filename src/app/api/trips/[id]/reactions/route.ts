import { auth } from "@/auth";
import { fail, handle, ok, readJson } from "@/lib/http";
import { featureOff } from "@/lib/settings";
import { toggleReaction } from "@/lib/trip-social";

export const dynamic = "force-dynamic";

/** Body: { emoji }. Turns the signed-in viewer's reaction on or off. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const userId = (await auth())?.user?.id;
    if (!userId) return fail(401, "sign in required");
    const off = await featureOff("comments");
    if (off) return fail(off.status, off.error);
    const b = (await readJson(req)) as { emoji?: unknown };
    return ok(await toggleReaction(id, b.emoji, userId));
  } catch (e) { return handle(e); }
}
