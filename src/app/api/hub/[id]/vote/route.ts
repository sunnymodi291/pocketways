import { clientIp, fail, handle, ok, readJson } from "@/lib/http";
import { voteHub } from "@/lib/hub-server";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** A friend's vote: no account needed, only the random id their browser keeps. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await allow("hubvote", clientIp(req), 90))) return fail(429, TOO_MANY);
    const { id } = await params;
    return ok(await voteHub(id, await readJson(req)));
  } catch (e) {
    return handle(e);
  }
}
