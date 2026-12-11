import { and, desc, gte, isNotNull, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { aiLog } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

const LOG_CAP = 1000;

/**
 * How Waymate and the other Groq calls are doing. Admins only.
 * It sends the last 90 days once, as small per-day totals plus the newest calls, and the page works out any time range,
 * feature or filter from that, so those buttons answer at once with no new request.
 */
export async function GET() {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const db = await getDb();
    const now = Math.floor(Date.now() / 1000);
    const since = now - 90 * 86_400;
    const where = gte(aiLog.at, since);
    const logCols = { id: aiLog.id, at: aiLog.at, source: aiLog.source, note: aiLog.note, model: aiLog.model, ok: aiLog.ok, error: aiLog.error, prompt: aiLog.promptTokens, completion: aiLog.completionTokens, ms: aiLog.ms, tried: aiLog.tried, reqLeft: aiLog.reqLeft, reqLimit: aiLog.reqLimit, tokLeft: aiLog.tokLeft, tokLimit: aiLog.tokLimit };
    const calls = sql<number>`count(*)::int`;
    const failed = sql<number>`count(*) filter (where not ${aiLog.ok})::int`;
    const tokens = sql<number>`coalesce(sum(${aiLog.promptTokens} + ${aiLog.completionTokens}), 0)::int`;
    const ist = sql<string>`to_char(to_timestamp(${aiLog.at}) at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;

    const [cells, allowRows, [lastMin], [lastDay], recent] = await Promise.all([
      db.select({
        day: ist, source: aiLog.source, model: aiLog.model, calls, failed, tokens,
        prompt: sql<number>`coalesce(sum(${aiLog.promptTokens}), 0)::int`,
        completion: sql<number>`coalesce(sum(${aiLog.completionTokens}), 0)::int`,
        okCalls: sql<number>`count(*) filter (where ${aiLog.ok})::int`,
        okMs: sql<number>`coalesce(sum(${aiLog.ms}) filter (where ${aiLog.ok}), 0)::int`,
        retried: sql<number>`count(*) filter (where ${aiLog.tried} > 1)::int`,
        last: sql<number>`max(${aiLog.at})::int`,
      }).from(aiLog).where(where).groupBy(ist, aiLog.source, aiLog.model),
      db.select({ at: aiLog.at, model: aiLog.model, reqLeft: aiLog.reqLeft, reqLimit: aiLog.reqLimit, tokLeft: aiLog.tokLeft, tokLimit: aiLog.tokLimit }).from(aiLog).where(isNotNull(aiLog.reqLimit)).orderBy(desc(aiLog.at)).limit(60),
      db.select({ calls, tokens, failed }).from(aiLog).where(and(gte(aiLog.at, now - 60), ne(aiLog.model, "none"))),
      db.select({ calls, tokens, failed }).from(aiLog).where(and(gte(aiLog.at, now - 86_400), ne(aiLog.model, "none"))),
      db.select(logCols).from(aiLog).where(where).orderBy(desc(aiLog.at), desc(aiLog.id)).limit(LOG_CAP),
    ]);
    return ok({ cells, allowance: allowRows[0] ?? null, perModel: Object.values(Object.fromEntries([...allowRows].reverse().map((r) => [r.model, r]))), lastMin, lastDay, recent, capped: recent.length >= LOG_CAP });
  } catch (e) {
    console.error("ai stats", e);
    return fail(500, "server error");
  }
}
