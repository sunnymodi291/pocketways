import { auth } from "@/auth";
import { fail, handle, ok, readJson } from "@/lib/http";
import { deletePack, getPack, patchPack } from "@/lib/pack-server";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Signed-out people learn nothing, not even whether a list exists. */
const me = async () => (await auth())?.user?.id ?? null;

export async function GET(_req: Request, ctx: Ctx) {
  try {
    const u = await me();
    if (!u) return fail(401, "sign in to see this list");
    return ok(await getPack((await ctx.params).id, u));
  } catch (e) {
    return handle(e);
  }
}

/** One change at a time: tick, add an extra, remove one, tick one. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const u = await me();
    if (!u) return fail(401, "sign in required");
    if (!(await allow("packedit", u, 600, 600))) return fail(429, TOO_MANY);
    return ok(await patchPack((await ctx.params).id, await readJson(req), u));
  } catch (e) {
    return handle(e);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const u = await me();
    if (!u) return fail(401, "sign in required");
    return ok(await deletePack((await ctx.params).id, u));
  } catch (e) {
    return handle(e);
  }
}
