import { z } from "zod";
import { adminId } from "@/lib/admin";
import { ensureCatalog } from "@/lib/catalog-server";
import { fail, ok } from "@/lib/http";
import { loadAirports } from "@/lib/airports";
import { suggestDestination, suggestOrigin, type MonthlyClimate, type PlaceCandidate } from "@/lib/place-suggest";

export const dynamic = "force-dynamic";

/** Look a place up by name. Admins only. */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (q.length < 2 || q.length > 80) return ok({ places: [] });
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r?.ok) return fail(502, "place search is not available right now");
  const j = (await r.json().catch(() => ({}))) as { results?: Record<string, unknown>[] };
  const places: PlaceCandidate[] = (j.results ?? []).map((x) => ({
    name: String(x.name ?? ""), admin1: x.admin1 ? String(x.admin1) : undefined, country: String(x.country ?? ""), countryCode: String(x.country_code ?? ""),
    lat: Number(x.latitude), lng: Number(x.longitude), elevation: typeof x.elevation === "number" ? x.elevation : undefined, population: typeof x.population === "number" ? x.population : undefined,
  })).filter((p) => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  return ok({ places });
}

const body = z.object({
  kind: z.enum(["destination", "origin"]),
  place: z.object({
    name: z.string().min(1).max(120), admin1: z.string().max(120).optional(), country: z.string().max(120), countryCode: z.string().max(3),
    lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), elevation: z.number().optional(), population: z.number().optional(),
  }),
});

/** Work out what can be filled in for a chosen place (location, season, costs, airport). */
export async function POST(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  let parsed;
  try { parsed = body.safeParse(await req.json()); } catch { return fail(400, "bad json"); }
  if (!parsed.success) return fail(400, "bad data");
  const { kind, place } = parsed.data;
  const cat = await ensureCatalog();
  // every airport in the world with flights, so the nearest one can be filled in; the catalog's own airports are the fallback
  const airports = await loadAirports();
  const known = airports ?? [...cat.origins, ...cat.destinations];
  const within = airports ? 150 : 60;
  if (kind === "origin") return ok(suggestOrigin(place, known, cat.origins.map((o) => o.id), within));

  // last full year of weather, as monthly figures
  const year = new Date().getFullYear() - 1;
  let climate: MonthlyClimate | null = null;
  const w = await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${place.lat}&longitude=${place.lng}&start_date=${year}-01-01&end_date=${year}-12-31&daily=temperature_2m_mean,precipitation_sum&timezone=auto`, { signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (w?.ok) {
    const d = (await w.json().catch(() => null)) as { daily?: { time: string[]; temperature_2m_mean: (number | null)[]; precipitation_sum: (number | null)[] } } | null;
    if (d?.daily?.time?.length) {
      const temp = Array<number>(12).fill(0), n = Array<number>(12).fill(0), rain = Array<number>(12).fill(0);
      d.daily.time.forEach((t, i) => {
        const m = Number(t.slice(5, 7)) - 1;
        const tv = d.daily!.temperature_2m_mean[i], rv = d.daily!.precipitation_sum[i];
        if (tv != null) { temp[m] += tv; n[m]++; }
        if (rv != null) rain[m] += rv;
      });
      if (n.every((x) => x > 0)) climate = { temp: temp.map((s, i) => s / n[i]), rain };
    }
  }
  return ok(suggestDestination(place, climate, known, cat.destinations.map((x) => x.id), within, { vibeIds: cat.vibes.map((v) => v.id), destinations: cat.destinations }));
}