import { eq, isNotNull, inArray, lt, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { authUsers, pushLog, pushSubs } from "@/db/schema";
import { roleOfEmail } from "./staff-roles";
import { pushOn } from "./settings";
import type { PushKind } from "./settings-defs";
import { sendPush, type PushPayload, type PushSub } from "./webpush";

const forget = async (endpoints: string[]) => {
  if (!endpoints.length) return;
  const db = await getDb();
  await db.delete(pushSubs).where(inArray(pushSubs.endpoint, endpoints));
};

/** Sends to each device (50 at a time); devices that have unsubscribed are removed. Returns how many got it. */
export async function pushTo(subs: PushSub[], payload: PushPayload) {
  const gone: string[] = [];
  let sent = 0;
  for (let i = 0; i < subs.length; i += 50) {
    await Promise.all(subs.slice(i, i + 50).map(async (s) => {
      const r = await sendPush(s, payload);
      if (r === "sent") sent++;
      else if (r === "gone") gone.push(s.endpoint);
    }));
  }
  await forget(gone).catch(() => {});
  return sent;
}

export type LogKind = "fareAlert" | "fareTip" | "tripReminder" | "install" | "welcome" | "manual";

/** Opens a history line before sending, so the notification can carry its id and a tap can be counted. Returns 0 when it could not be written. */
export async function startLog(e: { kind: LogKind; payload: PushPayload; userId?: string | null; target?: string; by?: string; total: number }): Promise<number> {
  try {
    const db = await getDb();
    const [r] = await db.insert(pushLog).values({ at: Math.floor(Date.now() / 1000), kind: e.kind, title: e.payload.title.slice(0, 120), body: e.payload.body.slice(0, 300), userId: e.userId ?? null, target: e.target ?? "", by: e.by ?? "system", sent: 0, total: e.total }).returning({ id: pushLog.id });
    return r?.id ?? 0;
  } catch (err) { console.error("push log", err); return 0; }
}

/** Fills in how many devices got it. Never throws. */
export async function finishLog(id: number, sent: number) {
  if (!id) return;
  try { const db = await getDb(); await db.update(pushLog).set({ sent }).where(eq(pushLog.id, id)); } catch (err) { console.error("push log", err); }
}

/** Sends to some devices and keeps a history line that counts taps. Returns how many got it. */
export async function pushLogged(subs: PushSub[], payload: PushPayload, meta: { kind: LogKind; userId?: string | null; target?: string; by?: string }) {
  const id = await startLog({ ...meta, payload, total: subs.length });
  const sent = subs.length ? await pushTo(subs, { ...payload, lid: id || undefined }) : 0;
  await finishLog(id, sent);
  return sent;
}

/** One line in the history of notifications. Never throws: a log problem must not stop a notification. Rows older than 90 days are dropped now and then. */
export async function logPush(e: { kind: LogKind; payload: PushPayload; userId?: string | null; target?: string; by?: string; sent: number; total: number }) {
  try {
    const db = await getDb();
    const now = Math.floor(Date.now() / 1000);
    await db.insert(pushLog).values({ at: now, kind: e.kind, title: e.payload.title.slice(0, 120), body: e.payload.body.slice(0, 300), userId: e.userId ?? null, target: e.target ?? "", by: e.by ?? "system", sent: e.sent, total: e.total });
    if (Math.random() < 0.02) await db.delete(pushLog).where(lt(pushLog.at, now - 90 * 86400));
  } catch (err) { console.error("push log", err); }
}

const cols = { endpoint: pushSubs.endpoint, p256dh: pushSubs.p256dh, auth: pushSubs.auth };

/** Every device a signed-in person turned notifications on for. Does nothing when this kind of notification is switched off. */
export async function pushToUser(userId: string, payload: PushPayload, kind: PushKind) {
  try {
    if (!(await pushOn(kind))) return 0;
    const db = await getDb();
    const subs = await db.select(cols).from(pushSubs).where(eq(pushSubs.userId, userId));
    if (!subs.length) return 0; // people with no device are not worth a line
    return await pushLogged(subs, payload, { kind, userId });
  } catch { return 0; }
}

/** The admins' devices (people who are admins and turned notifications on). */
export async function pushToAdmins(payload: PushPayload, kind: PushKind) {
  try {
    if (!(await pushOn(kind))) return 0;
    const subs = await adminDevices();
    return await pushLogged(subs, payload, { kind, target: "admins" });
  } catch { return 0; }
}

export async function adminDevices() {
  const db = await getDb();
  const rows = await db.select({ ...cols, email: authUsers.email }).from(pushSubs).innerJoin(authUsers, eq(authUsers.id, pushSubs.userId)).limit(1000);
  const admin = await Promise.all(rows.map(async (r) => (await roleOfEmail(r.email)) === "admin"));
  return rows.filter((_, i) => admin[i]);
}

/** Groups of signed-in people, worked out from what they have done in the app. */
export const SEGMENTS = ["alerts", "trips", "nosave", "new"] as const;
export type Segment = (typeof SEGMENTS)[number];
export const SEGMENT_LABEL: Record<Segment, string> = { alerts: "people with a fare alert", trips: "people with a saved trip", nosave: "people with no saved trip", new: "people who joined this week" };
const HAS_TRIP = sql`select user_id from user_data where jsonb_array_length(saved) > 0`;
const segmentWhere = (s: Segment): SQL => {
  if (s === "alerts") return sql`${pushSubs.userId} in (select user_id from reminders where kind = 'fare')`;
  if (s === "trips") return sql`${pushSubs.userId} in (${HAS_TRIP})`;
  if (s === "nosave") return sql`${pushSubs.userId} is not null and ${pushSubs.userId} not in (${HAS_TRIP})`;
  return sql`${pushSubs.userId} in (select id from "user" where "createdAt" >= now() - interval '7 days')`;
};
/** How many devices are in each group, for the admin page. */
export async function segmentCounts(): Promise<Record<Segment, number>> {
  const db = await getDb();
  // one query for all four counts instead of four round trips
  const [r] = await db.select({
    alerts: sql<number>`(count(*) filter (where ${segmentWhere("alerts")}))::int`,
    trips: sql<number>`(count(*) filter (where ${segmentWhere("trips")}))::int`,
    nosave: sql<number>`(count(*) filter (where ${segmentWhere("nosave")}))::int`,
    new: sql<number>`(count(*) filter (where ${segmentWhere("new")}))::int`,
  }).from(pushSubs);
  return { alerts: r?.alerts ?? 0, trips: r?.trips ?? 0, nosave: r?.nosave ?? 0, new: r?.new ?? 0 };
}

export type Audience = "all" | "users" | "admins" | "me" | "user" | Segment;
export const isSegment = (a: unknown): a is Segment => (SEGMENTS as readonly unknown[]).includes(a);

/** The devices for one audience of a hand-sent notification. */
export async function devicesFor(audience: Audience, me: string, userId?: string): Promise<PushSub[]> {
  const db = await getDb();
  if (audience === "user") return userId ? db.select(cols).from(pushSubs).where(eq(pushSubs.userId, userId)) : [];
  if (audience === "admins") return adminDevices();
  if (audience === "me") return db.select(cols).from(pushSubs).where(eq(pushSubs.userId, me));
  if (isSegment(audience)) return db.select(cols).from(pushSubs).where(segmentWhere(audience)).limit(5000);
  if (audience === "users") return db.select(cols).from(pushSubs).where(isNotNull(pushSubs.userId)).limit(5000);
  return db.select(cols).from(pushSubs).limit(5000);
}
