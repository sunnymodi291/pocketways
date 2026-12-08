/** Cheapest return fare for a route and month. Shared by the fare API and the price-alert job. */
export type FareResult =
  | { status: "ok"; data: Record<string, unknown> & { found: boolean; price?: number } }
  | { status: "unconfigured" }
  | { status: "error" };

const TTL = 6 * 3600 * 1000;
const istDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** Remembers the cheapest live fare seen today for this route and month. Never throws and never slows the answer. */
async function remember(from: string, to: string, month: string, price: number) {
  try {
    const [{ getDb }, { fareHistory }, { sql }] = await Promise.all([import("@/db"), import("@/db/schema"), import("drizzle-orm")]);
    const db = await getDb();
    await db.insert(fareHistory).values({ fromId: from, toId: to, month, day: istDay(), price: Math.round(price) })
      .onConflictDoUpdate({ target: [fareHistory.fromId, fareHistory.toId, fareHistory.month, fareHistory.day], set: { price: sql`least(${fareHistory.price}, excluded.price)` } });
  } catch (e) { console.error("fare history", e); }
}
const cache = new Map<string, { t: number; v: FareResult }>();

export async function getFare(from: string, to: string, month: string): Promise<FareResult> {
  const key = `${from}-${to}-${month}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;

  let out: FareResult;
  if (process.env.FARE_MOCK === "1") {
    const base = 3000 + ([...(from + to)].reduce((a, c) => a + c.charCodeAt(0), 0) % 40) * 150;
    out = { status: "ok", data: { found: true, price: base * 2, transfers: base % 2 === 0 ? 0 : 1, link: "https://www.aviasales.com/", mock: true, fetched_at: new Date().toISOString() } };
  } else {
    const token = process.env.TRAVELPAYOUTS_TOKEN;
    if (!token) return { status: "unconfigured" };
    const params = new URLSearchParams({ origin: from, destination: to, departure_at: month, one_way: "false", currency: "inr", sorting: "price", limit: "1", token });
    const r = await fetch("https://api.travelpayouts.com/aviasales/v3/prices_for_dates?" + params, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (!r?.ok) return { status: "error" };
    const row = ((await r.json()).data ?? [])[0] as { price: number; transfers?: number; link?: string } | undefined;
    if (!row) out = { status: "ok", data: { found: false } };
    else {
      let link = row.link?.startsWith("/") ? "https://www.aviasales.com" + row.link : row.link || "";
      const marker = process.env.TRAVELPAYOUTS_MARKER;
      if (marker && link) link += (link.includes("?") ? "&" : "?") + "marker=" + encodeURIComponent(marker);
      out = { status: "ok", data: { found: true, price: row.price, transfers: row.transfers ?? 0, link, fetched_at: new Date().toISOString() } };
    }
  }
  cache.set(key, { t: Date.now(), v: out });
  if (out.status === "ok" && out.data.found && typeof out.data.price === "number" && !out.data.mock) void remember(from, to, month, out.data.price);
  return out;
}