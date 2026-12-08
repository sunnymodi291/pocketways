/**
 * What the Travelpayouts partner account has earned, read from their API with the same token as the fares.
 * It is only a read of your balance, so nothing here can spend or change anything. Travelpayouts keeps the balance
 * per currency, like {"balance":{"usd":"0","eur":"0","rub":"0"}}, so we return one amount per currency. If the token is
 * missing or the answer is not in a shape we recognise, we say so instead of guessing a number.
 */
export type Revenue =
  | { status: "unconfigured" }
  | { status: "error"; message: string }
  | { status: "ok"; balances: { currency: string; amount: number }[]; /** everything added up in rupees at today's rate, or null if the rate could not be fetched */ inr: number | null; /** rupees per US dollar used for that */ usdInr: number | null; raw: string };

/** { usd: "12.5", eur: 0 } to [{ currency: "USD", amount: 12.5 }, ...]; anything that is not a 3-letter code with a number is skipped. */
function perCurrency(v: unknown): { currency: string; amount: number }[] {
  if (!v || typeof v !== "object" || Array.isArray(v)) return [];
  const out: { currency: string; amount: number }[] = [];
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    const n = typeof val === "number" ? val : typeof val === "string" && val.trim() !== "" ? Number(val) : NaN;
    if (/^[a-z]{3}$/i.test(k) && Number.isFinite(n)) out.push({ currency: k.toUpperCase(), amount: n });
  }
  return out;
}

/** Rupees per US dollar, euro and rouble today, from a free public rates feed (no key). Null when it cannot be reached. */
async function rates(): Promise<{ usd: number; eur: number; rub: number } | null> {
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    const j = (await r.json()) as { rates?: Record<string, number> };
    const inr = j.rates?.INR, eur = j.rates?.EUR, rub = j.rates?.RUB;
    if (!inr || !eur || !rub) return null;
    return { usd: inr, eur: inr / eur, rub: inr / rub };
  } catch { return null; }
}

export async function travelpayoutsRevenue(): Promise<Revenue> {
  const token = process.env.TRAVELPAYOUTS_TOKEN;
  if (!token) return { status: "unconfigured" };
  try {
    const r = await fetch("https://api.travelpayouts.com/finance/v2/get_user_balance", { headers: { "X-Access-Token": token, Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return { status: "error", message: r.status === 401 || r.status === 403 ? "Travelpayouts did not accept the token" : `Travelpayouts answered ${r.status}` };
    const json = (await r.json()) as { balance?: unknown };
    const balances = perCurrency(json?.balance ?? json);
    const fx = await rates();
    const per: Record<string, number | undefined> = { USD: fx?.usd, EUR: fx?.eur, RUB: fx?.rub };
    // only add up when every currency that holds money has a rate, so the total is never missing a part
    const held = balances.filter((b) => b.amount > 0);
    const inr = fx && held.every((b) => per[b.currency] !== undefined) ? held.reduce((a, b) => a + b.amount * (per[b.currency] as number), 0) : null;
    return { status: "ok", balances, inr, usdInr: fx?.usd ?? null, raw: JSON.stringify(json).slice(0, 600) };
  } catch {
    return { status: "error", message: "Couldn't reach Travelpayouts" };
  }
}
