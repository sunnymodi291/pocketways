import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/auth";
import { DbNotConfigured, getDb } from "@/db";
import { reminders } from "@/db/schema";
import { ensureCatalog } from "@/lib/catalog-server";
import { IATA, destOf, originOf } from "@/lib/engine";
import { fail, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { featureOff, limit } from "@/lib/settings";
import { todayIST, diffDays } from "@/lib/reminder-dates";

export const dynamic = "force-dynamic";
const id = z.string().regex(/^[a-z0-9-]{1,32}$/);
const body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("trip"), destId: id, from: id, startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), days: z.number().int().min(1).max(15) }),
  z.object({ kind: z.literal("fare"), destId: id, from: id, month: z.number().int().min(1).max(12), threshold: z.number().int().min(1000).max(500_000) }),
]);

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const userId = async () => (await auth())?.user?.id;

export async function GET() {
  const uid = await userId();
  if (!uid) return fail(401, "sign in required");
  try {
    const db = await getDb();
    const rows = await db.select().from(reminders).where(eq(reminders.userId, uid));
    return ok({ reminders: rows.map((r) => ({ id: r.id, kind: r.kind, destId: r.destId, from: r.fromId, startDate: r.startDate, days: r.days, month: r.month, threshold: r.threshold })) });
  } catch (e) { return failDb(e); }
}

/** Ask for a trip-start reminder (with a weather check) or a fare-drop alert. */
export async function POST(req: Request) {
  const uid = await userId();
  if (!uid) return fail(401, "sign in required");
  // three independent checks, asked together
  const [off, allowed] = await Promise.all([featureOff("reminders"), allow("reminder", uid, 30), ensureCatalog()]);
  if (off) return fail(off.status, off.error);
  if (!allowed) return fail(429, TOO_MANY);
  let parsed;
  try { parsed = body.safeParse(await req.json()); } catch { return fail(400, "bad json"); }
  if (!parsed.success) return fail(400, "bad data");
  const b = parsed.data;
  if (!destOf(b.destId) || !originOf(b.from)) return fail(400, "unknown destination or city");

  if (b.kind === "trip") {
    const until = diffDays(b.startDate, todayIST());
    if (until < 1) return fail(400, "pick a start date from tomorrow onwards");
    if (until > 730) return fail(400, "that date is too far away");
  } else if (!IATA[b.from] || !IATA[b.destId] || IATA[b.from] === IATA[b.destId]) {
    return fail(400, "no flights to track on this route");
  }

  try {
    const db = await getDb();
    const same = b.kind === "trip"
      ? and(eq(reminders.userId, uid), eq(reminders.kind, "trip"), eq(reminders.destId, b.destId), eq(reminders.fromId, b.from), eq(reminders.startDate, b.startDate))
      : and(eq(reminders.userId, uid), eq(reminders.kind, "fare"), eq(reminders.destId, b.destId), eq(reminders.fromId, b.from), eq(reminders.month, b.month));
    const [existing] = await db.select().from(reminders).where(same);
    if (existing) {
      // asking again just refreshes the alert (new price limit, and it may email again)
      if (b.kind === "fare") await db.update(reminders).set({ threshold: b.threshold, sent: {} }).where(eq(reminders.id, existing.id));
      return ok({ id: existing.id, updated: true });
    }
    const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(reminders).where(eq(reminders.userId, uid));
    const max = await limit("remindersPerUser");
    if (Number(n) >= max) return fail(429, `you can keep up to ${max} reminders. Delete some first`);
    const rid = randomId();
    await db.insert(reminders).values(
      b.kind === "trip"
        ? { id: rid, userId: uid, kind: "trip", destId: b.destId, fromId: b.from, startDate: b.startDate, days: b.days, created: Math.floor(Date.now() / 1000) }
        : { id: rid, userId: uid, kind: "fare", destId: b.destId, fromId: b.from, month: b.month, threshold: b.threshold, created: Math.floor(Date.now() / 1000) },
    );
    return ok({ id: rid });
  } catch (e) { return failDb(e); }
}

/** ?id=... removes one reminder, ?all=1 removes all of them. */
export async function DELETE(req: Request) {
  const uid = await userId();
  if (!uid) return fail(401, "sign in required");
  const q = new URL(req.url).searchParams;
  if (q.get("all") === "1") {
    try {
      const db = await getDb();
      await db.delete(reminders).where(eq(reminders.userId, uid));
      return ok({ deleted: true });
    } catch (e) { return failDb(e); }
  }
  const rid = q.get("id") ?? "";
  if (!/^[a-f0-9]{12}$/.test(rid)) return fail(400, "bad id");
  try {
    const db = await getDb();
    await db.delete(reminders).where(and(eq(reminders.id, rid), eq(reminders.userId, uid)));
    return ok({ deleted: true });
  } catch (e) { return failDb(e); }
}