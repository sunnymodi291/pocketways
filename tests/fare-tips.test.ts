import { describe, expect, it } from "vitest";
import { findDrop, mentionedRecently, monthsAhead } from "@/lib/fare-tips";

const days = (prices: number[], end = "2026-12-08") => prices.map((price, i) => ({ day: new Date(Date.parse(end) - (prices.length - i) * 864e5).toISOString().slice(0, 10), price }));

describe("findDrop", () => {
  it("finds a clear drop against the usual price", () => {
    const d = findDrop(days([9000, 9200, 8800, 9100, 9000]), "2026-12-08", 6800);
    expect(d).toEqual({ price: 6800, usual: 9000, saves: 2200, pct: 24 });
  });
  it("stays quiet without enough history", () => expect(findDrop(days([9000, 9000, 9000]), "2026-12-08", 5000)).toBeNull());
  it("ignores small wobbles, by percent and by rupees", () => {
    expect(findDrop(days([9000, 9000, 9000, 9000]), "2026-12-08", 8200)).toBeNull(); // 9% and 800 rupees
    expect(findDrop(days([30000, 30000, 30000, 30000]), "2026-12-08", 27000)).toBeNull(); // 10% even though 3000 rupees
    expect(findDrop(days([6000, 6000, 6000, 6000]), "2026-12-08", 4900)).toBeNull(); // 18% but only 1100 rupees
  });
  it("is not fooled by one odd old day and ignores prices older than 30 days", () => {
    const h = [...days([9000, 9000, 9000, 9000]), { day: "2026-09-01", price: 2000 }, { day: "2026-12-08", price: 1 }];
    expect(findDrop(h, "2026-12-08", 6000)?.usual).toBe(9000);
  });
  it("does not call a rise a drop", () => expect(findDrop(days([5000, 5000, 5000, 5000]), "2026-12-08", 9000)).toBeNull());
});

describe("monthsAhead and repeats", () => {
  it("lists the next months and rolls over the year", () => {
    expect(monthsAhead("2026-11-20").map((m) => m.ym)).toEqual(["2026-12", "2027-01"]);
    expect(monthsAhead("2026-12-08")).toEqual([{ month: 1, year: 2027, ym: "2027-01" }, { month: 2, year: 2027, ym: "2027-02" }]);
  });
  it("does not repeat a route within two weeks", () => {
    expect(mentionedRecently({ "goa-2027-01": "2026-12-01" }, "goa-2027-01", "2026-12-08")).toBe(true);
    expect(mentionedRecently({ "goa-2027-01": "2026-11-20" }, "goa-2027-01", "2026-12-08")).toBe(false);
    expect(mentionedRecently({}, "goa-2027-01", "2026-12-08")).toBe(false);
  });
});
