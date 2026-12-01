import { describe, expect, it } from "vitest";
import { computeResults, defaultState } from "@/lib/engine";
import { pickSurprises } from "@/lib/surprise";

const results = computeResults({ ...defaultState(), budget: 40000, budgetMode: "pp", scope: "india", sort: "match" }).results;

describe("surprise me", () => {
  it("returns up to three different trips", () => {
    const picks = pickSurprises(results, 3);
    expect(picks.length).toBe(Math.min(3, results.length));
    expect(new Set(picks.map((p) => p.d.id)).size).toBe(picks.length);
  });
  it("shows the best match first", () => {
    const picks = pickSurprises(results, 3);
    for (let i = 1; i < picks.length; i++) expect(picks[i - 1].score).toBeGreaterThanOrEqual(picks[i].score);
  });
  it("is different when shuffled with a different draw", () => {
    if (results.length < 6) return;
    const a = pickSurprises(results, 3, () => 0).map((p) => p.d.id).join();
    const b = pickSurprises(results, 3, () => 0.99).map((p) => p.d.id).join();
    expect(a).not.toBe(b);
  });
  it("copes with too few results", () => {
    expect(pickSurprises([], 3)).toEqual([]);
    expect(pickSurprises(results.slice(0, 1), 3)).toHaveLength(Math.min(1, results.length));
  });
});
