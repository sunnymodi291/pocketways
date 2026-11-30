import { describe, expect, it } from "vitest";
import { holidaysForYear, upcomingBreaks, ymd } from "@/lib/holidays";

describe("holidays", () => {
  it("computes Good Friday from Easter", () => {
    expect(holidaysForYear(2027).find((h) => h.name === "Good Friday")?.date).toBe("2027-03-26");
    expect(holidaysForYear(2026).find((h) => h.name === "Good Friday")?.date).toBe("2026-04-03");
  });
  it("finds a no-leave long weekend for a Friday holiday (Christmas 2026)", () => {
    const b = upcomingBreaks(new Date(2026, 11, 1), 3).find((x) => x.holidays.some((h) => h.name === "Christmas"))!;
    expect(ymd(b.start)).toBe("2026-12-25");
    expect(ymd(b.end)).toBe("2026-12-27");
    expect(b.days).toBe(3);
    expect(b.leave).toHaveLength(0);
  });
  it("offers a one-day-off bridge for a Tuesday holiday (Republic Day 2027)", () => {
    const list = upcomingBreaks(new Date(2027, 0, 1), 2).filter((x) => x.holidays.some((h) => h.name === "Republic Day"));
    expect(list).toHaveLength(1);
    expect(list[0].days).toBe(4);
    expect(list[0].leave.map(ymd)).toEqual(["2027-01-25"]);
  });
  it("never returns a break that starts in the past or is shorter than three days", () => {
    const now = new Date(2026, 5, 15);
    for (const b of upcomingBreaks(now, 12)) {
      expect(b.start.getTime()).toBeGreaterThanOrEqual(new Date(2026, 5, 15).getTime());
      expect(b.days).toBeGreaterThanOrEqual(3);
    }
  });
});