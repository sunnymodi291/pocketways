export interface Airport { iata: string; name: string; lat: number; lng: number }

const TTL = 7 * 86400_000;
const g = globalThis as unknown as { __twair?: { at: number; list: Airport[] } };

/**
 * Every airport with scheduled flights, from Travelpayouts' public data file (no key needed). Kept in memory for a
 * week. Null when it cannot be fetched, and callers then fall back to the airports already in the catalog.
 */
export async function loadAirports(): Promise<Airport[] | null> {
  const hit = g.__twair;
  if (hit && Date.now() - hit.at < TTL) return hit.list;
  const r = await fetch("https://api.travelpayouts.com/data/en/airports.json", { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r?.ok) return hit?.list ?? null;
  const rows = (await r.json().catch(() => null)) as { code?: string; name?: string; iata_type?: string; flightable?: boolean; coordinates?: { lat?: number; lon?: number } }[] | null;
  if (!Array.isArray(rows)) return hit?.list ?? null;
  const list: Airport[] = rows
    .filter((x) => x.flightable && x.iata_type === "airport" && /^[A-Z]{3}$/.test(x.code ?? "") && typeof x.coordinates?.lat === "number" && typeof x.coordinates?.lon === "number")
    .map((x) => ({ iata: x.code!, name: String(x.name ?? x.code), lat: x.coordinates!.lat!, lng: x.coordinates!.lon! }));
  if (!list.length) return hit?.list ?? null;
  g.__twair = { at: Date.now(), list };
  return list;
}