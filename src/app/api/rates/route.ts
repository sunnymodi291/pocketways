import { clientIp, fail, okCached } from "@/lib/http";
import { memo } from "@/lib/memo";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** How much of each currency one rupee buys, from a free daily rates feed. Remembered for 12 hours. */
const rates = () =>
  memo("rates:inr", 12 * 3600_000, async () => {
    const r = await fetch("https://open.er-api.com/v6/latest/INR", { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("rates feed " + r.status);
    const j = (await r.json()) as { rates?: Record<string, number>; time_last_update_unix?: number };
    if (!j.rates) throw new Error("rates feed had no rates");
    return { rates: j.rates, at: j.time_last_update_unix ?? null };
  });

export async function GET(req: Request) {
  const code = (new URL(req.url).searchParams.get("code") ?? "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return fail(400, "bad currency");
  if (!(await allow("rates", clientIp(req), 120))) return fail(429, TOO_MANY);
  try {
    const { rates: all, at } = await rates();
    const perInr = all[code];
    if (typeof perInr !== "number") return fail(404, "unknown currency");
    return okCached({ code, perInr, at }, 3600, 86_400);
  } catch (e) {
    console.error("rates", e);
    return fail(502, "rates unavailable");
  }
}
