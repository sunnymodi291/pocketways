import { createHash } from "node:crypto";
import { and, desc, eq, gte, ilike, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { authUsers, pushLog, pushSubs } from "@/db/schema";
import { roleOfEmail } from "@/lib/staff-roles";
import { adminId } from "@/lib/admin";
import { actorEmail, audit } from "@/lib/audit";
import { describeAgent, guessFromService, serviceOf } from "@/lib/device";
import { fail, handle, ok, readJson } from "@/lib/http";
import { devicesFor, logPush, pushTo, type Audience } from "@/lib/push-server";
import { allow } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { pushConfigured } from "@/lib/webpush";

export const dynamic = "force-dynamic";

const ACTION = "sent a notification";

/** The notifications page: counts and switches. ?part=devices or ?part=history load those tabs, ?find=text finds people with devices for the picker. Admins only. */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const db = await getDb();
    const find = new URL(req.url).searchParams.get("find");
    if (find !== null) {
      const q = `%${find.trim().replace(/[%_\\]/g, "").slice(0, 60)}%`;
      const rows = await db
        .select({ id: authUsers.id, name: authUsers.name, email: authUsers.email, devices: sql<number>`count(${pushSubs.endpoint})::int` })
        .from(authUsers).innerJoin(pushSubs, eq(pushSubs.userId, authUsers.id))
        .where(find.trim() ? or(ilike(authUsers.name, q), ilike(authUsers.email, q)) : undefined)
        .groupBy(authUsers.id).orderBy(desc(sql`count(${pushSubs.endpoint})`)).limit(8);
      return ok({ users: rows.map((r) => ({ id: r.id, name: r.name ?? "", email: r.email ?? "", devices: r.devices })) });
    }

    const now = Math.floor(Date.now() / 1000);
    const part = new URL(req.url).searchParams.get("part");

    // the devices tab: the newest 100 and how many there are in all
    if (part === "devices") {
      const [all, [t]] = await Promise.all([
        db.select({ endpoint: pushSubs.endpoint, userId: pushSubs.userId, created: pushSubs.created, welcomed: pushSubs.welcomed, ua: pushSubs.ua, name: authUsers.name, email: authUsers.email })
          .from(pushSubs).leftJoin(authUsers, eq(authUsers.id, pushSubs.userId)).orderBy(desc(pushSubs.created)).limit(100),
        db.select({ n: sql<number>`count(*)::int` }).from(pushSubs),
      ]);
      const admins = new Set((await Promise.all([...new Set(all.map((d) => (d.email ?? "").toLowerCase()).filter(Boolean))].map(async (e) => ((await roleOfEmail(e)) === "admin" ? e : null)))).filter((e): e is string => !!e));
      const list = all.map((d) => {
        const a = describeAgent(d.ua);
        return {
          id: createHash("sha1").update(d.endpoint).digest("hex").slice(0, 8),
          userId: d.userId, name: d.name ?? "", email: d.email ?? "", admin: d.email ? admins.has(d.email.toLowerCase()) : false,
          device: d.ua ? a.label : guessFromService(serviceOf(d.endpoint)), phone: a.phone, kind: a.kind, service: serviceOf(d.endpoint), created: d.created, welcomed: d.welcomed,
        };
      });
      return ok({ list, total: t.n });
    }

    // the history tab: the latest 200 notifications
    if (part === "history") {
      const log = await db.select({ l: pushLog, name: authUsers.name, email: authUsers.email }).from(pushLog).leftJoin(authUsers, eq(authUsers.id, pushLog.userId)).orderBy(desc(pushLog.at)).limit(200);
      return ok({ history: log.map(({ l, name, email }) => ({ id: l.id, at: l.at, kind: l.kind, title: l.title, body: l.body, to: l.target || name || email || "", by: l.by, sent: l.sent, total: l.total })) });
    }

    // the page itself: only counts, so it opens fast however many devices there are
    const [[c], perPerson, [w], s] = await Promise.all([
      db.select({ total: sql<number>`count(*)::int`, signed: sql<number>`count(${pushSubs.userId})::int`, people: sql<number>`count(distinct ${pushSubs.userId})::int` }).from(pushSubs),
      db.select({ email: authUsers.email, n: sql<number>`count(*)::int` }).from(pushSubs).innerJoin(authUsers, eq(authUsers.id, pushSubs.userId)).groupBy(authUsers.email).limit(2000),
      db.select({ runs: sql<number>`count(*)::int`, sent: sql<number>`coalesce(sum(${pushLog.sent}), 0)::int`, total: sql<number>`coalesce(sum(${pushLog.total}), 0)::int` }).from(pushLog).where(gte(pushLog.at, now - 7 * 86400)),
      getSettings(),
    ]);
    const isAdm = await Promise.all(perPerson.map(async (r) => (await roleOfEmail(r.email)) === "admin"));
    return ok({
      configured: pushConfigured(),
      devices: { total: c.total, signedIn: c.signed, anonymous: c.total - c.signed, people: c.people, admins: perPerson.filter((_, i) => isAdm[i]).reduce((t, r) => t + r.n, 0) },
      week: w,
      settings: Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith("push."))),
    });
  } catch (e) { return handle(e); }
}

/** Sends one notification by hand. Admins only, limited, switched off by the master switch, and written to the audit log. */
export async function POST(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  try {
    if (!pushConfigured()) return fail(503, "notifications are not set up on this server (VAPID keys are missing)");
    const b = (await readJson(req)) as { title?: unknown; body?: unknown; url?: unknown; audience?: unknown; userId?: unknown };
    const title = typeof b.title === "string" ? b.title.trim() : "";
    const body = typeof b.body === "string" ? b.body.trim() : "";
    const url = typeof b.url === "string" && b.url.trim() ? b.url.trim() : "/";
    const audience = b.audience as Audience;
    if (!title || title.length > 60) return fail(400, "the title is needed, up to 60 characters");
    if (!body || body.length > 160) return fail(400, "the message is needed, up to 160 characters");
    if (!/^\/[^\s/\\]?[^\s\\]*$/.test(url) || url.length > 200) return fail(400, "the link must be a page on this site, like /guides");
    if (!["all", "users", "admins", "me", "user"].includes(audience)) return fail(400, "pick who gets it");
    if (!(await getSettings())["push.all"]) return fail(409, "notifications are switched off. Turn on \"Send notifications\" first");

    let who = "";
    let target: string | undefined;
    if (audience === "user") {
      target = typeof b.userId === "string" ? b.userId : "";
      const db = await getDb();
      const [u] = await db.select({ name: authUsers.name, email: authUsers.email }).from(authUsers).where(and(eq(authUsers.id, target)));
      if (!u) return fail(404, "that person was not found");
      who = ` ${u.email ?? u.name ?? ""}`;
    }
    const solo = audience === "me" || audience === "user";
    if (!(await allow(solo ? "push-test-admin" : "push-broadcast", me, solo ? 30 : 5, solo ? 3600 : 86400))) {
      return fail(429, solo ? "too many sends to single people, try again later" : "you reached today's limit for sending to groups");
    }
    const subs = await devicesFor(audience, me, target);
    const sent = subs.length ? await pushTo(subs, { title, body, url, tag: solo ? "admin-direct" : "broadcast" }) : 0;
    const label = { all: "everyone", users: "signed-in people", admins: "admins", me: "just me", user: "" }[audience];
    await logPush({ kind: "manual", payload: { title, body }, userId: audience === "user" ? target : audience === "me" ? me : null, target: label, by: await actorEmail(), sent, total: subs.length });
    await audit(await actorEmail(), ACTION, `to ${audience === "user" ? "person" + who : audience}: "${title}", reached ${sent} of ${subs.length} devices`);
    return ok({ sent, total: subs.length });
  } catch (e) { return handle(e); }
}
