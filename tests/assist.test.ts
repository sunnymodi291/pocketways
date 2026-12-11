import { describe as suite, expect, it } from "vitest";
import { cleanFilters, describe, parseQuery, type Ctx } from "@/lib/assist";

const ctx: Ctx = {
  origins: [{ id: "bengaluru", name: "Bengaluru" }, { id: "mumbai", name: "Mumbai" }, { id: "goa", name: "Goa" }],
  vibes: [{ id: "beach", label: "Beaches" }, { id: "hills", label: "Hills" }, { id: "heritage", label: "Heritage" }, { id: "adventure", label: "Adventure" }],
};
const now = new Date("2026-12-11T10:00:00Z");

suite("parseQuery", () => {
  it("reads the example sentence", () => {
    expect(parseQuery("4 days, ₹25k, October, beaches", ctx, now)).toMatchObject({ days: 4, budget: 25000, month: 10, vibes: ["beach"] });
  });
  it("does not take a day or people count for money", () => {
    const f = parseQuery("5 days for 4 people october", ctx, now);
    expect(f.budget).toBeUndefined();
    expect(f).toMatchObject({ days: 5, travelers: 4, month: 10 });
  });
  it("reads lakh, thousand and plain numbers", () => {
    expect(parseQuery("1.5 lakh total", ctx, now)).toMatchObject({ budget: 150000, budgetMode: "total" });
    expect(parseQuery("under 30,000 per person", ctx, now)).toMatchObject({ budget: 30000, budgetMode: "pp" });
  });
  it("counts nights as days plus one and knows weekends", () => {
    expect(parseQuery("3 nights", ctx, now).days).toBe(4);
    expect(parseQuery("a long weekend trip", ctx, now).days).toBe(4);
    expect(parseQuery("a weekend", ctx, now).days).toBe(3);
  });
  it("uses a starting city only after 'from'", () => {
    expect(parseQuery("trip from Bengaluru", ctx, now).from).toBe("bengaluru");
    expect(parseQuery("trip to Goa", ctx, now).from).toBeUndefined();
  });
  it("reads group, mode and hours", () => {
    expect(parseQuery("honeymoon by train under 12 hours", ctx, now)).toMatchObject({ group: "couple", travelers: 2, transport: "train", maxTravel: 12 });
    expect(parseQuery("solo trip", ctx, now)).toMatchObject({ group: "solo", travelers: 1 });
  });
  it("matches words that mean a vibe", () => {
    expect(parseQuery("sea and sand", ctx, now).vibes).toEqual(["beach"]);
    expect(parseQuery("mountains and trekking", ctx, now).vibes).toEqual(expect.arrayContaining(["hills", "adventure"]));
  });
  it("only treats 'may' as a month when it is clearly one", () => {
    expect(parseQuery("we may go somewhere", ctx, now).month).toBeUndefined();
    expect(parseQuery("a trip in may", ctx, now).month).toBe(5);
  });
  it("understands 'next month'", () => { expect(parseQuery("next month", ctx, now).month).toBe(1); });
  it("returns nothing for nonsense", () => { expect(Object.keys(parseQuery("hello there", ctx, now))).toEqual([]); });
});

suite("cleanFilters", () => {
  it("drops anything invalid", () => {
    expect(cleanFilters({ from: "nowhere", budget: -5, days: 99, month: 13, vibes: ["beach", "bogus"], transport: "boat", group: "friends", kids: "yes" }, ctx)).toEqual({ vibes: ["beach"], group: "friends" });
  });
  it("accepts valid values and numeric strings", () => {
    expect(cleanFilters({ from: "mumbai", budget: "20000", days: 3, month: 11, transport: "flight", stay: "mid", kids: true }, ctx)).toEqual({ from: "mumbai", budget: 20000, days: 3, month: 11, transport: "flight", stay: "mid", kids: true });
  });
  it("survives junk", () => { expect(cleanFilters(null, ctx)).toEqual({}); expect(cleanFilters("x", ctx)).toEqual({}); });
});

suite("describe", () => {
  it("lists what was understood", () => {
    expect(describe({ budget: 25000, days: 4, month: 10, vibes: ["beach"] }, ctx)).toEqual(["₹25,000 per person", "4 days", "October", "Beaches"]);
  });
});
