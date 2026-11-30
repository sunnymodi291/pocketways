import { describe, expect, it } from "vitest";
import { isCovered, monthsOf } from "@/lib/coverage";
import { parseTrending } from "@/lib/ai-draft";

const have = [
  { id: "thailand", name: "Bangkok & Phuket" },
  { id: "nepal", name: "Kathmandu & Pokhara" },
  { id: "vietnam", name: "Hanoi & Ha Long Bay" },
  { id: "kashmir", name: "Srinagar & Gulmarg" },
  { id: "manali", name: "Manali" },
  { id: "goa", name: "Goa" },
];

describe("is a suggested place already covered?", () => {
  it("matches one part of a bundled destination name", () => {
    for (const n of ["Bangkok", "Phuket", "Kathmandu", "Pokhara", "Ha Long Bay", "Gulmarg", "Srinagar"]) expect(isCovered(n, have), n).toBe(true);
  });
  it("matches by name or link name, ignoring case, accents and spacing", () => {
    expect(isCovered("manali", have)).toBe(true);
    expect(isCovered("GOA", have)).toBe(true);
    expect(isCovered("Old Manali", have)).toBe(true); // an area of a place we have
    expect(isCovered("Thailand", have)).toBe(true); // matches the link name
  });
  it("lets genuinely new places through, without false matches on short names", () => {
    for (const n of ["Hampi", "Gokarna", "Bali", "Ladakh", "Spiti Valley", "Goan Beach Town"]) expect(isCovered(n, have), n).toBe(false); // "Goa" inside "Goan" is too short to count
    expect(isCovered("Gokarna", have)).toBe(false);
    expect(isCovered("", have)).toBe(false);
  });
});

describe("trending list", () => {
  it("drops ideas we already cover, including parts of a bundled name, and repeats", () => {
    const out = parseTrending({ destinations: [
      { name: "Bangkok", countryCode: "TH" }, { name: "Kathmandu" }, { name: "Gokarna", region: "Karnataka", countryCode: "in", season: "Oct-Mar" }, { name: "Gokarna" }, { name: "Spiti Valley" },
    ] }, have);
    expect(out.map((t) => t.name)).toEqual(["Gokarna", "Spiti Valley"]);
  });
  it("keeps up to fifteen", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ name: `Place${String.fromCharCode(65 + (i % 26))}${i}` }));
    expect(parseTrending({ destinations: many }, have)).toHaveLength(15);
  });
});

describe("months from a season", () => {
  it("reads ranges, including ones that wrap round the year", () => {
    expect(monthsOf("Nov-Feb")).toEqual([1, 2, 11, 12]);
    expect(monthsOf("Oct–Mar")).toEqual([1, 2, 3, 10, 11, 12]);
    expect(monthsOf("Apr-Jun, Sep-Oct")).toEqual([4, 5, 6, 9, 10]);
  });
  it("reads single months and ignores other words", () => {
    expect(monthsOf("March and October")).toEqual([3, 10]);
    expect(monthsOf("all year")).toEqual([]);
    expect(monthsOf("")).toEqual([]);
  });
});