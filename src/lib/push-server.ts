import { eq, isNotNull, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { authUsers, pushSubs } from "@/db/schema";
import { isAdminEmail } from "./admin-emails";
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

const cols = { endpoint: pushSubs.endpoint, p256dh: pushSubs.p256dh, auth: pushSubs.auth };

/** Every device a signed-in person turned notifications on for. Does nothing when this kind of notification is switched off. */
export async function pushToUser(userId: string, payload: PushPayload, kind: PushKind) {
  try {
    if (!(await pushOn(kind))) return 0;
    const db = await getDb();
    return await pushTo(await db.select(cols).from(pushSubs).where(eq(pushSubs.userId, userId)), payload);
  } catch { return 0; }
}

/** The admins' devices (people who are admins and turned notifications on). */
export async function pushToAdmins(payload: PushPayload, kind: PushKind) {
  try {
    if (!(await pushOn(kind))) return 0;
    return await pushTo(await adminDevices(), payload);
  } catch { return 0; }
}

export async function adminDevices() {
  const db = await getDb();
  const rows = await db.select({ ...cols, email: authUsers.email }).from(pushSubs).innerJoin(authUsers, eq(authUsers.id, pushSubs.userId)).limit(1000);
  return rows.filter((r) => isAdminEmail(r.email));
}

export type Audience = "all" | "users" | "admins" | "me";

/** The devices for one audience of a hand-sent notification. */
export async function devicesFor(audience: Audience, me: string): Promise<PushSub[]> {
  const db = await getDb();
  if (audience === "admins") return adminDevices();
  if (audience === "me") return db.select(cols).from(pushSubs).where(eq(pushSubs.userId, me));
  if (audience === "users") return db.select(cols).from(pushSubs).where(isNotNull(pushSubs.userId)).limit(5000);
  return db.select(cols).from(pushSubs).limit(5000);
}
