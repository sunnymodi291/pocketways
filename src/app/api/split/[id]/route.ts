import { auth } from "@/auth";
import { fail, handle, ok, readJson } from "@/lib/http";
import { SPLIT_ID } from "@/lib/split";
import { deleteGroup, getGroup, patchGroup } from "@/lib/split-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Signed-out people learn nothing, not even whether a sheet exists. */
async function who() {
  const u = (await auth())?.user;
  return u?.id ? { id: u.id, name: u.name ?? null } : null;
}

export async function GET(_req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const me = await who();
    if (!me) return fail(401, "sign in to see this sheet");
    if (!SPLIT_ID.test(id)) return fail(404, "sheet not found");
    return ok(await getGroup(id, me));
  } catch (e) {
    return handle(e);
  }
}

/** One change at a time (add or edit an expense, add a person, record a payment, rename): applied to the latest data. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const me = await who();
    if (!me) return fail(401, "sign in required");
    if (!SPLIT_ID.test(id)) return fail(404, "sheet not found");
    return ok(await patchGroup(id, await readJson(req), me));
  } catch (e) {
    return handle(e);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const me = await who();
    if (!me) return fail(401, "sign in required");
    if (!SPLIT_ID.test(id)) return fail(404, "sheet not found");
    return ok(await deleteGroup(id, me));
  } catch (e) {
    return handle(e);
  }
}
