import { auth } from "@/auth";
import { clientIp, fail, handle, ok, readJson } from "@/lib/http";
import { featureOff } from "@/lib/settings";
import { createGroup, listMyGroups } from "@/lib/split-server";

export const dynamic = "force-dynamic";

/** My sheets. */
export async function GET() {
  try {
    const user = (await auth())?.user;
    if (!user?.id) return fail(401, "sign in to see your sheets");
    return ok(await listMyGroups({ id: user.id, name: user.name ?? null }));
  } catch (e) {
    return handle(e);
  }
}

/** Start a sheet. Needs an account. */
export async function POST(req: Request) {
  try {
    const user = (await auth())?.user;
    if (!user?.id) return fail(401, "sign in to split costs");
    const off = await featureOff("split");
    if (off) return fail(off.status, off.error);
    return ok(await createGroup(await readJson(req), clientIp(req), { id: user.id, name: user.name ?? null }));
  } catch (e) {
    return handle(e);
  }
}
