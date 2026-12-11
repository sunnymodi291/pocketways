import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { DbNotConfigured, getDb } from "@/db";
import { authUsers, chatThreads, fareTips, pushSubs, reminders, sharedTrips, tripBookings, userData } from "@/db/schema";
import { fail } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Everything stored about the signed-in person, as one JSON file to download. No tokens, and nothing about anyone else. */
export async function GET() {
  const userId = (await auth())?.user?.id;
  if (!userId) return fail(401, "sign in required");
  if (!(await allow("export", userId, 10, 3600))) return fail(429, TOO_MANY);
  try {
    const db = await getDb();
    const [[u], [data], rem, books, shared, [tips], devices, [chat]] = await Promise.all([
      db.select({ name: authUsers.name, email: authUsers.email, joined: authUsers.createdAt }).from(authUsers).where(eq(authUsers.id, userId)),
      db.select().from(userData).where(eq(userData.userId, userId)),
      db.select().from(reminders).where(eq(reminders.userId, userId)),
      db.select().from(tripBookings).where(eq(tripBookings.userId, userId)),
      db.select().from(sharedTrips).where(eq(sharedTrips.userId, userId)),
      db.select().from(fareTips).where(eq(fareTips.userId, userId)),
      db.select({ created: pushSubs.created, device: pushSubs.ua }).from(pushSubs).where(eq(pushSubs.userId, userId)),
      db.select().from(chatThreads).where(eq(chatThreads.userId, userId)),
    ]);
    const out = {
      exportedAt: new Date().toISOString(),
      account: { name: u?.name ?? null, email: u?.email ?? null, joined: u?.joined ?? null },
      savedTrips: data?.saved ?? [],
      editedItineraries: data?.edits ?? {},
      reminders: rem.map(({ userId: _u, ...r }) => r),
      bookings: books.map(({ userId: _u, ...b }) => b),
      sharedTrips: shared.map(({ userId: _u, ...s }) => s),
      priceDropTips: tips ? { fromCity: tips.fromId, since: tips.created } : null,
      notificationDevices: devices,
      assistantChat: chat?.messages ?? [],
    };
    return new Response(JSON.stringify(out, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="pocketways-my-data.json"', "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error(e);
    return fail(500, "server error");
  }
}
