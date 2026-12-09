import { eq } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { authUsers } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { actorEmail, audit } from "@/lib/audit";
import { fail, ok } from "@/lib/http";
import { watchReveals } from "@/lib/journey-alerts";
import { eraseJourneys } from "@/lib/journey-store";
import { forget } from "@/lib/memo";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** A reason is required to see a person: at least 5 characters, written to the audit log with the reveal. */
const cleanReason = (r: string | null) => { const s = (r ?? "").replace(/\s+/g, " ").trim().slice(0, 120); return s.length >= 5 ? s : ""; };

/**
 * Shows one person's real name and email, on request, with a reason (?reason=). Each reveal is written to the audit log
 * with the reason, limited per admin, and the other admins are emailed when one admin reveals an unusual number. Admins only.
 */
export async function GET(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  const q = new URL(req.url).searchParams;
  const id = (q.get("id") ?? "").slice(0, 64);
  const reason = cleanReason(q.get("reason"));
  if (!id) return fail(400, "bad id");
  if (!reason) return fail(400, "Say why you need to see this person (at least 5 characters)");
  if (!(await allow("reveal-person", me, 30))) return fail(429, TOO_MANY);
  try {
    const db = await getDb();
    const [u] = await db.select({ id: authUsers.id, name: authUsers.name, email: authUsers.email }).from(authUsers).where(eq(authUsers.id, id)).limit(1);
    if (!u) return fail(404, "not found");
    const who = await actorEmail();
    await audit(who, "Revealed a user in journeys", `${u.email ?? u.id} · reason: ${reason}`);
    await watchReveals(who);
    return ok({ id: u.id, name: u.name ?? "", email: u.email ?? "" });
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("journey person", e);
    return fail(500, "server error");
  }
}

/** Erases everything recorded about one account (its visits, pages, clicks, funnel steps and the device they came from). Audited. Admins only. */
export async function DELETE(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  const id = (new URL(req.url).searchParams.get("id") ?? "").slice(0, 64);
  if (!id) return fail(400, "bad id");
  if (!(await allow("erase-person", me, 30))) return fail(429, TOO_MANY);
  try {
    const db = await getDb();
    const [u] = await db.select({ email: authUsers.email }).from(authUsers).where(eq(authUsers.id, id)).limit(1);
    const r = await eraseJourneys(id);
    forget("admin:journeys");
    forget("admin:funnel");
    await audit(await actorEmail(), "Erased a user's journeys", `${u?.email ?? id}: ${r.events} pages and clicks, ${r.steps} funnel steps, ${r.links} visit links`);
    return ok(r);
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("journey erase", e);
    return fail(500, "server error");
  }
}
