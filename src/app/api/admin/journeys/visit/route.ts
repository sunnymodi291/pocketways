import { asc, eq } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { authUsers, behaviorEvents, visitUsers } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { actorEmail, audit } from "@/lib/audit";
import { fail, ok } from "@/lib/http";
import { watchReveals } from "@/lib/journey-alerts";
import { maskEmail, maskName } from "@/lib/mask";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * One visit in full, on request: the pages and clicks in order and, for a signed-in visit, who it was. Opening a signed-in
 * visit is written to the audit log. Limited per admin so the list cannot be pulled out in bulk. Admins only.
 */
export async function GET(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  const q = new URL(req.url).searchParams;
  const id = q.get("id") ?? "";
  const reason = (q.get("reason") ?? "").replace(/s+/g, " ").trim().slice(0, 120);
  if (!/^[a-z0-9]{6,16}$/.test(id)) return fail(400, "bad id");
  if (!(await allow("reveal-visit", me, 60))) return fail(429, TOO_MANY);
  try {
    const db = await getDb();
    const [rows, who] = await Promise.all([
      db.select().from(behaviorEvents).where(eq(behaviorEvents.vid, id)).orderBy(asc(behaviorEvents.id)).limit(200),
      db.select({ id: authUsers.id, name: authUsers.name, email: authUsers.email }).from(visitUsers).innerJoin(authUsers, eq(authUsers.id, visitUsers.userId)).where(eq(visitUsers.vid, id)).limit(1),
    ]);
    const user = who[0] ? { id: who[0].id, name: who[0].name ?? "", email: who[0].email ?? "" } : null;
    // a signed-in visit stays locked until a reason is given; the timeline and identity are not sent before that
    if (user && reason.length < 5) return ok({ locked: true, user: { id: user.id, name: maskName(user.name), email: maskEmail(user.email) }, items: [] });
    if (user) { const who = await actorEmail(); await audit(who, "Viewed a signed-in visit", `${user.email} · reason: ${reason}`); await watchReveals(who); }
    return ok({ locked: false, user, items: rows.map((r) => ({ k: r.k, path: r.path, label: r.label, secs: r.secs })) });
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("journey visit", e);
    return fail(500, "server error");
  }
}
