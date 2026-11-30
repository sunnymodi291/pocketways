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
import { cleanMonthly } from "@/lib/ai-draft";
import { lakhs } from "@/lib/coverage";

describe("visitor estimates", () => {
  it("scales twelve monthly figures to add up to 100", () => {
    const m = cleanMonthly([5, 5, 5, 5, 5, 5, 5, 5, 10, 15, 20, 20])!;
    expect(m).toHaveLength(12);
    expect(Math.round(m.reduce((a, b) => a + b, 0))).toBe(100);
    expect(m[10]).toBe(19); // 20 of 105, scaled to a total of 100
    expect(cleanMonthly([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1])![0]).toBeCloseTo(8.3, 1);
  });
  it("rejects anything that is not twelve usable numbers", () => {
    expect(cleanMonthly([1, 2, 3])).toBeUndefined();
    expect(cleanMonthly(null)).toBeUndefined();
    expect(cleanMonthly(Array(12).fill(0))).toBeUndefined();
    expect(cleanMonthly([...Array(11).fill(1), -4])).toBeUndefined();
    expect(cleanMonthly([...Array(11).fill(1), "x"])).toBeUndefined();
  });
  it("keeps the estimates on a parsed idea, and drops absurd yearly counts", () => {
    const [a, b] = parseTrending({ destinations: [
      { name: "Gokarna", monthly: [4, 4, 4, 4, 4, 4, 4, 4, 12, 16, 20, 20], yearlyVisitors: 1_200_000 },
      { name: "Spiti Valley", monthly: "nope", yearlyVisitors: 9e15 },
    ] }, have);
    expect(a.yearly).toBe(1_200_000);
    expect(a.monthly).toHaveLength(12);
    expect(b.monthly).toBeUndefined();
    expect(b.yearly).toBe(300_000_000); // clamped, not trusted
  });
  it("writes counts the Indian way", () => {
    expect(lakhs(8500)).toBe("8,500");
    expect(lakhs(120_000)).toBe("1.2 lakh");
    expect(lakhs(1_000_000)).toBe("10 lakh");
    expect(lakhs(35_000_000)).toBe("3.5 crore");
    expect(lakhs(250_000_000)).toBe("25 crore");
  });
});
