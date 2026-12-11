/**
 * A record of every call to Groq: when, from where, which model, how many tokens, how long, and whether it worked.
 * Only counts and labels are kept. Never what was asked or answered, and nothing about who asked.
 */
export interface AiLogRow {
  source: string; note?: string; model: string; ok: boolean; error?: string;
  promptTokens: number; completionTokens: number; ms: number; tried: number;
  reqLeft?: number; reqLimit?: number; tokLeft?: number; tokLimit?: number;
}

const DAYS_KEPT = 90;

/** Saves one row. Never throws and is not waited for, so it can't slow an answer down or break it. */
export async function logAi(r: AiLogRow): Promise<void> {
  try {
    if (!process.env.DATABASE_URL) return;
    const [{ getDb }, { aiLog }, { lt }] = await Promise.all([import("@/db"), import("@/db/schema"), import("drizzle-orm")]);
    const db = await getDb();
    const now = Math.floor(Date.now() / 1000);
    await db.insert(aiLog).values({
      at: now, source: r.source.slice(0, 20), note: (r.note ?? "").slice(0, 40), model: r.model.slice(0, 80), ok: r.ok, error: (r.error ?? "").slice(0, 160),
      promptTokens: r.promptTokens, completionTokens: r.completionTokens, ms: r.ms, tried: r.tried,
      reqLeft: r.reqLeft ?? null, reqLimit: r.reqLimit ?? null, tokLeft: r.tokLeft ?? null, tokLimit: r.tokLimit ?? null,
    });
    if (Math.random() < 0.02) await db.delete(aiLog).where(lt(aiLog.at, now - DAYS_KEPT * 86_400));
  } catch (e) { console.error("ai log", e); }
}
