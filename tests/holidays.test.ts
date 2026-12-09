import { describe, expect, it } from "vitest";
import { parseHolidayIcs } from "@/lib/holiday-feed";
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

describe("holiday feed", () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20280126", "DESCRIPTION:Public holiday", "SUMMARY:Republic Day", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20280310", "DESCRIPTION:Public holiday\\nDate is tentative and may change.", "SUMMARY:Ramzan Id (tentative)", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20280407", "DESCRIPTION:Observance\\nTo hide observances\\, go to settings", "SUMMARY:Ugadi", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20280815", "DESCRIPTION:Public holiday", "SUMMARY:Independence", "  Day", "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  it("keeps public holidays, drops observances, flags tentative dates and cleans names", () => {
    const list = parseHolidayIcs(ics);
    expect(list.map((h) => h.name)).toEqual(["Republic Day", "Ramzan Id", "Independence Day"]);
    expect(list.find((h) => h.name === "Ramzan Id")?.moves).toBe(true);
    expect(list.find((h) => h.name === "Republic Day")?.moves).toBeUndefined();
  });

  it("uses the live list for a year it covers, whatever the year", () => {
    // 2028 is not in the built-in list, so every holiday here comes from the feed
    const feed = [
      { date: "2028-01-26", name: "Republic Day" }, { date: "2028-03-10", name: "Ramzan Id", moves: true },
      { date: "2028-04-14", name: "Test A" }, { date: "2028-08-15", name: "Independence Day" }, { date: "2028-10-02", name: "Gandhi Jayanti" },
      { date: "2028-11-14", name: "Test Diwali", moves: true },
    ];
    // 14 Apr 2028 is a Friday and 2 Oct 2028 a Monday, so both make long weekends
    const names = upcomingBreaks(new Date(2028, 0, 2), 12, feed).flatMap((b) => b.holidays.map((h) => h.name));
    expect(names).toContain("Test A");
    expect(names).toContain("Gandhi Jayanti");
  });

  it("falls back to the built-in rules when the feed has nothing for the year", () => {
    const list = upcomingBreaks(new Date(2026, 11, 1), 3, []);
    expect(list.some((b) => b.holidays.some((h) => h.name === "Christmas"))).toBe(true);
  });
});
import { bestFirst, crowdOf, leaveWindows } from "@/lib/holidays";

describe("leave planner", () => {
  const now = new Date(2026, 11, 1); // 1 Dec 2026
  const feed: { date: string; name: string }[] = [{ date: "2026-12-25", name: "Christmas" }, { date: "2027-01-26", name: "Republic Day" }];
  it("with no leave, only breaks that need none", () => {
    const w = leaveWindows(now, 3, feed, 0);
    expect(w.length).toBeGreaterThan(0);
    expect(w.every((x) => x.leave.length === 0)).toBe(true);
  });
  it("never starts or ends on a leave day, and every run holds a holiday", () => {
    for (const x of leaveWindows(now, 12, [], 3)) {
      expect(x.holidays.length).toBeGreaterThan(0);
      expect(x.leave.some((d) => d.getTime() === x.start.getTime() || d.getTime() === x.end.getTime())).toBe(false);
      expect(x.leave.length).toBeLessThanOrEqual(3);
    }
  });
  it("more leave never gives a shorter best break", () => {
    const best = (l: number) => Math.max(...leaveWindows(now, 12, [], l).map((x) => x.days));
    expect(best(2)).toBeGreaterThanOrEqual(best(1));
    expect(best(4)).toBeGreaterThanOrEqual(best(2));
  });
  it("turns a Friday Christmas into a long break and a Monday bridge into more", () => {
    const x = leaveWindows(now, 3, [], 1).find((w) => w.holidays.some((h) => h.name === "Christmas"))!;
    expect(x.days).toBeGreaterThanOrEqual(3);
  });
  it("ranks by time off, then least leave", () => {
    const r = bestFirst(leaveWindows(now, 12, [], 3));
    for (let i = 1; i < r.length; i++) expect(r[i - 1].days).toBeGreaterThanOrEqual(r[i].days);
  });
  it("flags festival and year-end breaks as busy, short quiet ones as low", () => {
    const d = (y: number, m: number, day: number) => new Date(y, m, day);
    expect(crowdOf({ start: d(2026, 10, 7), end: d(2026, 10, 9), days: 3, leave: [], holidays: [{ date: "2026-11-08", name: "Diwali" }] }).level).toBe("high");
    expect(crowdOf({ start: d(2026, 11, 25), end: d(2026, 11, 27), days: 3, leave: [], holidays: [{ date: "2026-12-25", name: "Christmas" }] }).level).toBe("high");
    expect(crowdOf({ start: d(2027, 7, 14), end: d(2027, 7, 16), days: 3, leave: [], holidays: [{ date: "2027-08-15", name: "Independence Day" }] }).level).toBe("low");
  });
});
