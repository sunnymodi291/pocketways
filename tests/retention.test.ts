import { describe, expect, it } from "vitest";
import { retention, weekOf, weekStart, type Row } from "@/lib/retention";

const DAY = 86_400;
// 2024-01-01 is a Monday; noon Indian time
const MON = Date.UTC(2024, 0, 1, 6, 30) / 1000;
const at = (week: number, day = 0) => MON + week * 7 * DAY + day * DAY;
const r = (pid: string, vid: string, t: number, k: Row["k"] = "v"): Row => ({ pid, vid, at: t, k });

describe("weeks", () => {
  it("start on Monday", () => {
    expect(weekStart(weekOf(MON))).toBe("2024-01-01");
    expect(weekOf(at(0, 6))).toBe(weekOf(MON));
    expect(weekOf(at(1, 0))).toBe(weekOf(MON) + 1);
  });
});

describe("retention", () => {
  const rows: Row[] = [
    // a, b first seen in week 0; a comes back in week 1; c first seen in week 1
    r("a", "a1", at(0)), r("a", "a2", at(1, 1)),
    r("b", "b1", at(0, 2)),
    r("c", "c1", at(1)),
  ];
  const now = at(2, 1);
  const res = retention(rows, now, 4);

  it("groups devices into cohorts by the week first seen", () => {
    expect(res.devices).toBe(3);
    expect(res.cohorts.map((c) => [c.start, c.size])).toEqual([["2024-01-01", 2], ["2024-01-08", 1]]);
  });
  it("works out how many came back each later week", () => {
    const c0 = res.cohorts[0];
    expect(c0.retained[0]).toBe(100);
    expect(c0.retained[1]).toBe(50);
    expect(c0.retained[2]).toBe(0);
    expect(c0.retained[3]).toBeNull(); // that week has not happened
    expect(res.cohorts[1].retained[1]).toBe(0);
  });
  it("averages week-one retention over cohorts old enough", () => {
    expect(res.week1).toBeCloseTo((1 / 3) * 100); // 1 of (2 + 1) devices came back the week after
  });
  it("counts new and returning devices per week", () => {
    const w1 = res.weekly.find((w) => w.start === "2024-01-08")!;
    expect(w1).toMatchObject({ active: 2, fresh: 1, returning: 1 });
  });
  it("compares engaged first visits with light ones", () => {
    const more = [...rows, r("a", "a1", at(0), "c"), r("a", "a1", at(0), "c"), r("a", "a1", at(0), "c")];
    const x = retention(more, now, 4).byFirstVisit;
    expect(x.engaged).toMatchObject({ size: 1, week1: 100 });
    expect(x.light.size).toBe(2); // b and c (the current week counts as underway)
    expect(x.light.week1).toBe(0);
  });
  it("handles nothing", () => {
    const e = retention([], now);
    expect(e.devices).toBe(0);
    expect(e.week1).toBeNull();
    expect(e.cohorts).toEqual([]);
  });
});
