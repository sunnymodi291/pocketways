import { describe, expect, it } from "vitest";
import { packingList, packingText } from "@/lib/packing";
import { DESTINATIONS } from "@/lib/catalog-store";
import type { Destination } from "@/lib/types";

const base = DESTINATIONS[0];
const make = (over: Partial<Destination>): Destination => ({ ...base, ...over });
const ids = (d: Destination, month = 12, days = 4, group: "couple" | "family" = "couple") => packingList(d, month, days, group).flatMap((g) => g.items.map((i) => i.id));

describe("packing list", () => {
  it("always covers the basics", () => {
    const all = ids(base);
    for (const need of ["id", "tickets", "meds", "charger", "shoes"]) expect(all).toContain(need);
  });
  it("adds passport, visa and an adapter abroad, and cash at home", () => {
    const abroad = ids(make({ intl: true, clim: "gulf" }));
    expect(abroad).toEqual(expect.arrayContaining(["passport", "visa", "adapter", "forex"]));
    expect(ids(make({ intl: false }))).toContain("cash");
    expect(ids(make({ intl: false }))).not.toContain("passport");
  });
  it("adds warm clothes for a cold place and swimwear for a beach", () => {
    expect(ids(make({ clim: "high" }), 1)).toEqual(expect.arrayContaining(["jacket", "thermals", "altitude"]));
    expect(ids(make({ clim: "beach", tags: ["beach"] }), 1)).toEqual(expect.arrayContaining(["swim", "sunscreen"]));
  });
  it("adds rain gear in the rains", () => {
    expect(ids(make({ clim: "plain" }), 8)).toEqual(expect.arrayContaining(["raincoat", "umbrella"]));
  });
  it("adds a section for kids", () => {
    expect(packingList(base, 12, 4, "family").some((g) => g.title === "With kids")).toBe(true);
    expect(packingList(make({ kids: false }), 12, 4, "couple").some((g) => g.title === "With kids")).toBe(false);
  });
  it("never repeats an item and keeps ids stable when the days change", () => {
    const a = ids(make({ clim: "high", tags: ["trek"] }), 1, 3);
    expect(new Set(a).size).toBe(a.length);
    expect(ids(base, 12, 3)).toEqual(ids(base, 12, 9));
  });
  it("shares as text with ticks", () => {
    const g = packingList(base, 12, 4);
    const text = packingText("Goa", g, new Set(["id"]), ["Board games"]);
    expect(text).toContain("[x] Government photo ID");
    expect(text).toContain("[ ] Board games");
  });
});
