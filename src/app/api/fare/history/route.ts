import { and, asc, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { fareHistory } from "@/db/schema";
import { clientIp, fail, handle, okCached } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** The cheapest fare we saw on each day for a route and month, for the last 90 days. Public: it is only prices. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const from = q.get("from") ?? "";
  const to = q.get("to") ?? "";
  const month = q.get("month") ?? "";
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || !/^\d{4}-\d{2}$/.test(month)) return fail(400, "bad params");
  try {
    const db = await getDb();
    const since = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() - 90 * 86_400_000));
    // the limit check and the lookup are independent, so they run together instead of one after the other
    const [allowed, rows] = await Promise.all([
      allow("farehist", clientIp(req), 120),
      db.select({ day: fareHistory.day, price: fareHistory.price }).from(fareHistory)
        .where(and(eq(fareHistory.fromId, from), eq(fareHistory.toId, to), eq(fareHistory.month, month), gte(fareHistory.day, since)))
        .orderBy(asc(fareHistory.day)),
    ]);
    if (!allowed) return fail(429, TOO_MANY);
    return okCached({ points: rows }, 300, 3600);
  } catch (e) {
    return handle(e);
  }
}
