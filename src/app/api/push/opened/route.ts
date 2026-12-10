import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { pushLog } from "@/db/schema";
import { allow } from "@/lib/rate-limit";
import { clientIp, fail, handle, ok, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

/** A device reports that someone tapped a notification (sent by the service worker). Counted for the History tab; carries no personal data. */
export async function POST(req: Request) {
  try {
    if (!(await allow("push-opened", clientIp(req), 120, 3600))) return fail(429, "too many");
    const id = Number(((await readJson(req)) as { id?: unknown })?.id);
    if (!Number.isInteger(id) || id <= 0) return fail(400, "bad id");
    const db = await getDb();
    await db.update(pushLog).set({ opened: sql`${pushLog.opened} + 1` }).where(eq(pushLog.id, id));
    return ok({});
  } catch (e) { return handle(e); }
}
