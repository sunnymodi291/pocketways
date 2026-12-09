import { and, asc, count, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { authUsers, behaviorEvents, funnelEvents, visitUsers } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { actorEmail, audit } from "@/lib/audit";
import { fail, ok } from "@/lib/http";
import { analyze, type Ev } from "@/lib/journey";
import { maskEmail, maskName } from "@/lib/mask";
import { forget, memo } from "@/lib/memo";
import { DEVICES } from "@/lib/source";

export const dynamic = "force-dynamic";
const DAY = 86_400;

/**
 * How people move through the site, worked out for you: ?days=7|30, optionally ?device=mobile|tablet|desktop and
 * ?user=<account id> to look at one signed-in person only. Visits made while signed in carry the person's name and
 * email; the rest stay anonymous. Admins only.
 */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  const q = new URL(req.url).searchParams;
  const days = [7, 30].includes(Number(q.get("days"))) ? Number(q.get("days")) : 30;
  const d = q.get("device") ?? "";
  const device = (DEVICES as readonly string[]).includes(d) ? d : "";
  const user = (q.get("user") ?? "").slice(0, 64);
  try {
    return ok(await memo(`admin:journeys:${days}:${device}:${user}`, 30_000, async () => {
      const db = await getDb();
      const from = Math.floor(Date.now() / 1000) - days * DAY;
      const filters = [gte(behaviorEvents.at, from)];
      if (device) filters.push(eq(behaviorEvents.device, device));
      if (user) {
        const mine = await db.select({ vid: visitUsers.vid }).from(visitUsers).where(eq(visitUsers.userId, user)).limit(2000);
        filters.push(inArray(behaviorEvents.vid, mine.length ? mine.map((m) => m.vid) : ["-"]));
      }
      const rows = await db.select().from(behaviorEvents).where(and(...filters)).orderBy(asc(behaviorEvents.id)).limit(60_000);
      const evs: Ev[] = rows.map((r) => ({ vid: r.vid, at: r.at, secs: r.secs, k: r.k as Ev["k"], path: r.path, label: r.label, device: r.device }));
      const j = analyze(evs);

      // who the signed-in visits belong to
      const vids = [...new Set(rows.map((r) => r.vid))];
      const links = vids.length ? await db.select({ vid: visitUsers.vid, id: authUsers.id, name: authUsers.name, email: authUsers.email }).from(visitUsers).innerJoin(authUsers, eq(authUsers.id, visitUsers.userId)).where(inArray(visitUsers.vid, vids.slice(0, 5000))) : [];
      const who = new Map(links.map((l) => [l.vid, { id: l.id, name: maskName(l.name ?? ""), email: maskEmail(l.email ?? "") }])); // masked: the real details are fetched one at a time
      const per = new Map<string, { id: string; name: string; email: string; visits: Set<string>; views: number; clicks: number; last: number }>();
      for (const r of rows) {
        const u = who.get(r.vid);
        if (!u) continue;
        const p = per.get(u.id) ?? per.set(u.id, { ...u, visits: new Set(), views: 0, clicks: 0, last: 0 }).get(u.id)!;
        p.visits.add(r.vid);
        if (r.k === "v") p.views++; else if (r.k === "c") p.clicks++;
        p.last = Math.max(p.last, r.at);
      }
      const people = [...per.values()].map((p) => ({ id: p.id, name: p.name, email: p.email, visits: p.visits.size, views: p.views, clicks: p.clicks, last: p.last })).sort((a, b) => b.last - a.last).slice(0, 60);
      const signedIn = new Set(links.map((l) => l.vid)).size;

      // unique visitors (devices that agreed to a random id) and how many of them were here before, or came back within the period
      const perPid = new Map<string, Set<string>>();
      for (const r of rows) if (r.pid) (perPid.get(r.pid) ?? perPid.set(r.pid, new Set()).get(r.pid)!).add(r.vid);
      const pids = [...perPid.keys()].slice(0, 3000);
      const earlier = pids.length ? await db.selectDistinct({ pid: behaviorEvents.pid }).from(behaviorEvents).where(and(inArray(behaviorEvents.pid, pids), lt(behaviorEvents.at, from))) : [];
      const was = new Set(earlier.map((e) => e.pid));
      const uniques = perPid.size;
      const returning = [...perPid.entries()].filter(([p, v]) => v.size > 1 || was.has(p)).length;

      const [[ev], [fu]] = await Promise.all([db.select({ n: count() }).from(behaviorEvents), db.select({ n: count() }).from(funnelEvents)]);

      // sessions carry no timelines: a visit is opened one at a time, on request
      return { days, device, user, uniques, returning, stored: { events: Number(ev?.n ?? 0), funnels: Number(fu?.n ?? 0) }, ...j, sessions: j.sessions.slice(0, 20).map((s) => ({ id: s.id, at: s.at, device: s.device, views: s.items.filter((i) => i.k === "v").length, clicks: s.items.filter((i) => i.k !== "v").length, user: who.get(s.id) ?? null })), people, signedIn, capped: rows.length >= 60_000 };
    }));
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("journeys", e);
    return fail(500, `server error: ${e instanceof Error ? e.message.slice(0, 300) : "unknown"}`);
  }
}

/**
 * Clears recorded journeys so the database stays small. ?keep=0 deletes everything, ?keep=7 or 14 deletes what is older
 * than that many days. ?funnels=1 also clears the step data behind Custom funnels. The deletion is written to the audit log.
 */
export async function DELETE(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  const q = new URL(req.url).searchParams;
  const keep = [0, 7, 14].includes(Number(q.get("keep"))) ? Number(q.get("keep")) : 0;
  const alsoFunnels = q.get("funnels") === "1";
  const raw = q.get("page") ?? ""; // one page only, like "/" or "/#results" (a screen inside a page)
  const onePage = /^\/[a-zA-Z0-9/_:.-]{0,78}(#[a-z][a-z0-9-]{0,19})?$/.test(raw) ? raw : "";
  try {
    const db = await getDb();
    const cut = Math.floor(Date.now() / 1000) - keep * DAY;
    const [pagePath, pageView] = onePage.split("#");
    const old = and(keep ? lt(behaviorEvents.at, cut) : undefined, onePage ? eq(behaviorEvents.path, pagePath) : undefined, onePage ? (pageView ? eq(behaviorEvents.view, pageView) : isNull(behaviorEvents.view)) : undefined);
    const events = await db.delete(behaviorEvents).where(old).returning({ id: behaviorEvents.id });
    // links to accounts go too, when nothing is left to link to
    const links = onePage ? [] : keep ? await db.delete(visitUsers).where(lt(visitUsers.at, cut)).returning({ v: visitUsers.vid }) : await db.delete(visitUsers).returning({ v: visitUsers.vid });
    const steps = alsoFunnels ? await db.delete(funnelEvents).where(keep ? lt(funnelEvents.at, cut) : undefined).returning({ id: funnelEvents.id }) : [];
    forget("admin:journeys");
    forget("admin:funnel");
    forget("admin:heatmap");
    forget("admin:retention");
    await audit(await actorEmail(), "Journeys cleared", `${onePage ? `Page ${onePage}, ` : ""}${keep ? `older than ${keep} days: ` : "everything: "}${events.length} clicks and pages, ${links.length} account links${alsoFunnels ? `, ${steps.length} funnel steps` : ""}`);
    return ok({ events: events.length, links: links.length, steps: steps.length });
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("journeys clear", e);
    return fail(500, "server error");
  }
}
