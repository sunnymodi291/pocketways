import { auth } from "@/auth";
import { fail, handle, ok } from "@/lib/http";
import { listMyPeople } from "@/lib/split-server";

export const dynamic = "force-dynamic";

/** People I have shared a sheet with before, to pick from when starting a new one. Names and references only, never account ids. */
export async function GET() {
  try {
    const user = (await auth())?.user;
    if (!user?.id) return fail(401, "sign in to see your people");
    return ok(await listMyPeople({ id: user.id, name: user.name ?? null }));
  } catch (e) {
    return handle(e);
  }
}
