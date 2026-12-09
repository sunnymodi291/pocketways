import { describe, expect, it } from "vitest";
import { analyze, cleanLabel, cleanPath, type Ev } from "@/lib/journey";

let n = 0;
const e = (vid: string, k: Ev["k"], path: string, secs: number, label: string | null = null): Ev => ({ vid, at: 1000 + n++, secs, k, path, label, device: "mobile" });

describe("page and label cleaning", () => {
  it("drops the query and replaces ids", () => {
    expect(cleanPath("/pack/ab12cd34?x=1")).toBe("/pack/:id");
    expect(cleanPath("/split/")).toBe("/split");
    expect(cleanPath("/")).toBe("/");
    expect(cleanPath("/privacy")).toBe("/privacy");
  });
  it("keeps control names and drops anything personal looking", () => {
    expect(cleanLabel("  Book this fare ")).toBe("Book this fare");
    expect(cleanLabel("me@example.com")).toBeNull();
    expect(cleanLabel("Order 123456")).toBeNull();
    expect(cleanLabel("")).toBeNull();
  });
});

describe("journeys", () => {
  const events = [
    e("a", "v", "/", 0), e("a", "c", "/", 5, "Plan a trip"), e("a", "v", "/trip", 8), e("a", "c", "/trip", 20, "Book this fare"),
    e("b", "v", "/", 0), e("b", "c", "/", 3, "Plan a trip"), e("b", "v", "/trip", 6),
    e("c", "v", "/", 0),
    e("d", "v", "/", 0), e("d", "d", "/", 2, "Price"), e("d", "d", "/", 3, "Price"), e("d", "d", "/", 4, "Price"),
  ];
  const j = analyze(events);

  it("counts visits, pages and people who left at once", () => {
    expect(j.visits).toBe(4);
    expect(j.pagesPerVisit).toBeCloseTo(1.5);
    expect(j.bounce).toBe(50); // c and d: one page and no real click (d only hit something that does nothing)
  });
  it("finds where people go next and where they leave", () => {
    expect(j.flows[0]).toMatchObject({ from: "/", to: "/trip", n: 2 });
    const home = j.pages.find((p) => p.path === "/")!;
    expect(home).toMatchObject({ views: 4, entries: 4, exits: 2 });
    expect(j.pages.find((p) => p.path === "/trip")!.exits).toBe(2);
  });
  it("ranks clicks and spots rage and dead clicks", () => {
    expect(j.clicks[0]).toMatchObject({ label: "Plan a trip", n: 2, visits: 2 });
    expect(j.dead[0]).toMatchObject({ label: "Price", n: 3 });
    expect(j.rage[0]).toMatchObject({ label: "Price", n: 1 });
  });
  it("keeps a readable timeline per visit, newest first", () => {
    expect(j.sessions).toHaveLength(4);
    expect(j.sessions.find((s) => s.id === "a")!.items.map((i) => i.k)).toEqual(["v", "c", "v", "c"]);
  });
  it("handles no events", () => {
    expect(analyze([]).visits).toBe(0);
  });
});
