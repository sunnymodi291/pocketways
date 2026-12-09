import { desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLog, authUsers, pushSubs } from "@/db/schema";
import { isAdminEmail } from "@/lib/admin-emails";
import { adminId } from "@/lib/admin";
import { actorEmail, audit } from "@/lib/audit";
import { fail, handle, ok, readJson } from "@/lib/http";
import { devicesFor, pushTo, type Audience } from "@/lib/push-server";
import { allow } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { pushConfigured } from "@/lib/webpush";

export const dynamic = "force-dynamic";

const ACTION = "sent a notification";

/** Subscribed devices, the notification switches and the latest hand-sent notifications. Admins only. */
export async function GET() {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const db = await getDb();
    const now = Math.floor(Date.now() / 1000);
    const [[t], [u], [w], [v], emails, history, s] = await Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(pushSubs),
      db.select({ n: sql<number>`count(*)::int` }).from(pushSubs).where(isNotNull(pushSubs.userId)),
      db.select({ n: sql<number>`count(*)::int` }).from(pushSubs).where(gte(pushSubs.created, now - 7 * 86400)),
      db.select({ n: sql<number>`count(*)::int` }).from(pushSubs).where(eq(pushSubs.welcomed, true)),
      db.select({ email: authUsers.email }).from(pushSubs).innerJoin(authUsers, eq(authUsers.id, pushSubs.userId)).limit(1000),
      db.select().from(auditLog).where(eq(auditLog.action, ACTION)).orderBy(desc(auditLog.at)).limit(15),
      getSettings(),
    ]);
    return ok({
      configured: pushConfigured(),
      devices: { total: t.n, signedIn: u.n, anonymous: t.n - u.n, thisWeek: w.n, installed: v.n, admins: emails.filter((e) => isAdminEmail(e.email)).length },
      settings: Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith("push."))),
      history: history.map((h) => ({ id: h.id, at: h.at, by: h.actor, detail: h.detail })),
    });
  } catch (e) { return handle(e); }
}

/** Sends one notification by hand. Admins only, limited, switched off by the master switch, and written to the audit log. */
export async function POST(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  try {
    if (!pushConfigured()) return fail(503, "notifications are not set up on this server (VAPID keys are missing)");
    const b = (await readJson(req)) as { title?: unknown; body?: unknown; url?: unknown; audience?: unknown };
    const title = typeof b.title === "string" ? b.title.trim() : "";
    const body = typeof b.body === "string" ? b.body.trim() : "";
    const url = typeof b.url === "string" && b.url.trim() ? b.url.trim() : "/";
    const audience = b.audience as Audience;
    if (!title || title.length > 60) return fail(400, "the title is needed, up to 60 characters");
    if (!body || body.length > 160) return fail(400, "the message is needed, up to 160 characters");
    if (!/^\/[^\s/\\]?[^\s\\]*$/.test(url) || url.length > 200) return fail(400, "the link must be a page on this site, like /guides");
    if (!["all", "users", "admins", "me"].includes(audience)) return fail(400, "pick who gets it");
    if (!(await getSettings())["push.all"]) return fail(409, "notifications are switched off. Turn on \"Send notifications\" first");
    if (!(await allow(audience === "me" ? "push-test-admin" : "push-broadcast", me, audience === "me" ? 30 : 5, audience === "me" ? 3600 : 86400))) {
      return fail(429, audience === "me" ? "too many tests, try again later" : "you reached today's limit for sending to people");
    }
    const subs = await devicesFor(audience, me);
    const sent = subs.length ? await pushTo(subs, { title, body, url, tag: audience === "me" ? "admin-test" : "broadcast" }) : 0;
    await audit(await actorEmail(), ACTION, `to ${audience}: "${title}", reached ${sent} of ${subs.length} devices`);
    return ok({ sent, total: subs.length });
  } catch (e) { return handle(e); }
}
