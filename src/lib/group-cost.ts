import { destOf, evaluate, defaultState, originOf } from "./engine";
import { DESTINATIONS } from "./catalog-store";

export interface MeetPerson { id: string; name: string; from: string; budget: number }

export interface MeetRow {
  id: string;
  /** what the trip costs each person, in the same order as the people */
  costs: { id: string; cost: number; within: boolean; hrs: number; mode: string }[];
  total: number;
  /** the biggest cost minus the smallest: how unevenly the group pays */
  spread: number;
  /** how many people it fits inside their budget */
  fits: number;
  /** everyone is inside their budget */
  all: boolean;
  /** how well the place suits the month */
  season: "peak" | "ok" | "off";
}

/**
 * The trips that suit a whole group starting from different cities: each person's cost is worked out from their own city.
 * The best ones fit the most people inside their budget, then cost the group least, with a lighter weight on fairness.
 */
export function rankMeet(people: MeetPerson[], days: number, month: number, limit = 12, only?: string[]): MeetRow[] {
  const who = people.filter((p) => originOf(p.from));
  if (!who.length) return [];
  const rows: MeetRow[] = [];
  for (const d of DESTINATIONS) {
    if (only ? !only.includes(d.id) : d.intl) continue; // when ranking the whole catalogue, domestic only: travel costs for everyone are comparable
    const costs = who.map((p) => {
      const st = { ...defaultState(), from: p.from, budget: p.budget, budgetMode: "pp" as const, days, month, travelers: 1, scope: "all" as const, maxTravel: 99 };
      const r = evaluate(st, d);
      return { id: p.id, cost: Math.round(r.cost.total), within: r.cost.total <= p.budget, hrs: r.mode?.hrs ?? 0, mode: r.mode?.mode ?? "" };
    });
    const nums = costs.map((c) => c.cost);
    const total = nums.reduce((a, b) => a + b, 0);
    const spread = Math.max(...nums) - Math.min(...nums);
    const fits = costs.filter((c) => c.within).length;
    const season = d.best.includes(month) ? "peak" : d.avoid.includes(month) ? "off" : "ok";
    rows.push({ id: d.id, costs, total, spread, fits, all: fits === who.length, season });
  }
  const weight = (r: MeetRow) => r.total + r.spread * 0.5 + (r.season === "off" ? 4000 * who.length : 0);
  rows.sort((a, b) => b.fits - a.fits || weight(a) - weight(b));
  if (only) { rows.sort((a, b) => only.indexOf(a.id) - only.indexOf(b.id)); return rows; }
  return rows.slice(0, limit).filter((r) => destOf(r.id));
}
