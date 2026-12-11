import { clientIp, fail, handle, ok, readJson } from "@/lib/http";
import { voteHub } from "@/lib/hub-server";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** A friend's vote: no account needed, only the random id their browser keeps. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    // the rate check runs alongside reading the trip, and must pass before anything is written
    const gate = allow("hubvote", clientIp(req), 90);
    const [{ id }, body] = await Promise.all([params, readJson(req)]);
    try { return ok(await voteHub(id, body, gate)); } catch (e) { if (!(await gate.catch(() => true))) return fail(429, TOO_MANY); throw e; }
  } catch (e) {
    return handle(e);
  }
}
