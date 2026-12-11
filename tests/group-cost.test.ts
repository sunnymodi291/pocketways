import { describe, expect, it } from "vitest";
import { rankMeet } from "@/lib/group-cost";
import { ORIGINS } from "@/lib/catalog-store";

const [a, b, c] = ORIGINS;

describe("meet-up ranking", () => {
  const people = [
    { id: "1", name: "A", from: a.id, budget: 20000 },
    { id: "2", name: "B", from: b.id, budget: 20000 },
    { id: "3", name: "C", from: c.id, budget: 20000 },
  ];
  it("works out each person's cost from their own city", () => {
    const rows = rankMeet(people, 4, 11);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.costs.map((x) => x.id)).toEqual(["1", "2", "3"]);
      expect(r.total).toBe(r.costs.reduce((s, x) => s + x.cost, 0));
      expect(r.spread).toBe(Math.max(...r.costs.map((x) => x.cost)) - Math.min(...r.costs.map((x) => x.cost)));
    }
  });
  it("puts the trips that fit the most people first", () => {
    const rows = rankMeet([{ ...people[0], budget: 1500 }, people[1], people[2]], 4, 11, 30);
    const fits = rows.map((r) => r.fits);
    expect(fits).toEqual([...fits].sort((x, y) => y - x));
  });
  it("has nothing to show with nobody, or with an unknown city", () => {
    expect(rankMeet([], 4, 11)).toEqual([]);
    expect(rankMeet([{ id: "x", name: "X", from: "nowhere", budget: 9000 }], 4, 11)).toEqual([]);
  });
});
