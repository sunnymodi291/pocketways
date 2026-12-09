import { describe, expect, it } from "vitest";
import { breakdown, computeFunnel, histogram, type Visit } from "@/lib/funnel";

const v = (id: string, at: Record<string, number>, source = "google", device = "mobile"): Visit => ({ id, start: 1000, source, device, at });
const STEPS = ["visit", "trip", "fare", "book"];

describe("funnel engine", () => {
  const visits = [
    v("a", { visit: 0, trip: 10, fare: 30, book: 90 }),
    v("b", { visit: 0, trip: 20, fare: 40 }),
    v("c", { visit: 0, trip: 15 }),
    v("d", { visit: 0 }),
  ];

  it("counts how many reached each step and the drop-off between them", () => {
    const r = computeFunnel(visits, STEPS);
    expect(r.steps.map((s) => s.count)).toEqual([4, 3, 2, 1]);
    expect(r.steps.map((s) => s.lost)).toEqual([0, 1, 1, 1]);
    expect(r.steps[1].fromPrev).toBe(75);
    expect(r.steps[3].fromFirst).toBe(25);
    expect(r.rate).toBe(25);
    expect(r.done).toBe(1);
  });

  it("measures the time between steps", () => {
    const r = computeFunnel(visits, STEPS);
    expect(r.steps[1].median).toBe(15); // 10 and 20 and 15 -> middle is 15 (gaps 10, 20, 15)
    expect(r.medianTotal).toBe(90);
    expect(r.totals).toEqual([90]);
  });

  it("only counts a visit when the steps happened in order", () => {
    const r = computeFunnel([v("x", { visit: 0, fare: 5, trip: 20 })], ["visit", "trip", "fare"]);
    expect(r.steps.map((s) => s.count)).toEqual([1, 1, 0]);
  });

  it("stops counting a visit that skips a step", () => {
    const r = computeFunnel([v("x", { visit: 0, fare: 5, book: 9 })], STEPS);
    expect(r.steps.map((s) => s.count)).toEqual([1, 0, 0, 0]);
  });

  it("applies a time window counted from the first step", () => {
    const slow = [v("a", { visit: 0, trip: 10, fare: 30, book: 90 })];
    expect(computeFunnel(slow, STEPS, 60).done).toBe(0);
    expect(computeFunnel(slow, STEPS, 120).done).toBe(1);
  });

  it("can start from a step other than the visit", () => {
    const r = computeFunnel(visits, ["trip", "fare"]);
    expect(r.started).toBe(3);
    expect(r.done).toBe(2);
  });

  it("records how far each visit got", () => {
    const r = computeFunnel(visits, STEPS);
    expect([...r.reached.entries()]).toEqual([["a", 4], ["b", 3], ["c", 2], ["d", 1]]);
  });

  it("handles no visits", () => {
    const r = computeFunnel([], STEPS);
    expect(r.started).toBe(0);
    expect(r.rate).toBe(0);
    expect(r.medianTotal).toBeNull();
  });

  it("splits by source and device", () => {
    const list = [v("1", { visit: 0, trip: 5 }, "google", "mobile"), v("2", { visit: 0, trip: 5 }, "google", "desktop"), v("3", { visit: 0 }, "direct", "mobile")];
    const bySource = breakdown(list, ["visit", "trip"], 0, "source");
    expect(bySource[0]).toMatchObject({ key: "google", started: 2, done: 2, rate: 100 });
    expect(bySource[1]).toMatchObject({ key: "direct", started: 1, done: 0 });
    expect(breakdown(list, ["visit", "trip"], 0, "device").map((g) => g.key)).toEqual(["mobile", "desktop"]);
  });

  it("buckets the time to finish", () => {
    const h = histogram([5, 20, 45, 90, 4000]);
    expect(h.find((b) => b.label === "< 10s")!.n).toBe(1);
    expect(h.find((b) => b.label === "1h+")!.n).toBe(1);
    expect(h.reduce((a, b) => a + b.n, 0)).toBe(5);
  });
});
