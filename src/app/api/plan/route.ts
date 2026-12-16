import { ensureCatalog } from "@/lib/catalog-server";
import { ORIGINS, VIBES } from "@/lib/catalog-store";
import { computeResults, defaultState, hrsLabel, MONTHS } from "@/lib/engine";
import { fetchHolidayFeed } from "@/lib/holiday-feed";
import { breakName, upcomingBreaks, ymd } from "@/lib/holidays";
import { destIconName } from "@/lib/icons";
import { clientIp, fail, handle, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const int = (v: string | null, lo: number, hi: number, d: number) => { const n = Number(v); return v && Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : d; };

/**
 * The trip search for the browser add-on: the same engine the site runs, answered as a short list. Public and read-only,
 * so it is limited per address. With no query it just lists the cities and moods the search understands.
 */
export async function GET(req: Request) {
  try {
    await ensureCatalog();
    const u = new URL(req.url).searchParams;
    if (u.get("meta")) return ok({ origins: ORIGINS.map((o) => ({ id: o.id, name: o.name })), vibes: VIBES.map((v) => ({ id: v.id, label: v.label })), months: MONTHS });
    if (u.get("weekend")) {
      // the next long weekend, counted in India's time whatever the server's clock says
      const ist = new Date(Date.now() + 19_800_000);
      const today = new Date(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
      const b = upcomingBreaks(today, 12, await fetchHolidayFeed())[0];
      return ok({ weekend: b ? { name: breakName(b), start: ymd(b.start), end: ymd(b.end), days: b.days, leave: b.leave.map(ymd) } : null });
    }
    if (!(await allow("plan", clientIp(req), 120, 3600))) return fail(429, TOO_MANY);
    const st = defaultState();
    const from = u.get("from") ?? "";
    if (ORIGINS.some((o) => o.id === from)) st.from = from;
    st.budget = int(u.get("budget"), 1000, 1_000_000, st.budget);
    st.days = int(u.get("days"), 1, 15, st.days);
    st.month = int(u.get("month"), 1, 12, st.month);
    st.travelers = int(u.get("travelers"), 1, 10, 1); // the budget is per person
    const ids = new Set(VIBES.map((v) => v.id));
    st.vibes = (u.get("vibes") ?? "").split(",").filter((v) => ids.has(v)).slice(0, 4);
    const { results } = computeResults(st);
    return ok({
      count: results.length,
      from: st.from, budget: st.budget, days: st.days, month: st.month,
      travelers: st.travelers,
      trips: results.slice(0, int(u.get("limit"), 1, 24, 8)).map((r) => ({
        id: r.d.id, name: r.d.name, state: r.d.state, total: Math.round(r.cost.total * st.travelers), pp: Math.round(r.cost.total), // the engine's cost is already per person; total is for the whole group score: r.score, season: r.season,
        icon: destIconName(r.d),
        hrs: r.mode ? Math.round(r.mode.hrs * 10) / 10 : 0,
        travel: r.mode ? `${hrsLabel(r.mode.hrs)} by ${r.mode.mode}` : "",
      })),
    });
  } catch (e) { return handle(e); }
}
