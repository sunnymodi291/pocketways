import { describe, expect, it } from "vitest";
import { dishCoverage, fillMissingDishes, kindsOf } from "@/lib/dishes";
import { destinationWriteSchema } from "@/lib/destination-schema";
import { gaps, type Item } from "@/components/admin/fields";
import { sanitizeDraft } from "@/lib/ai-draft";
import { TEST_DESTINATIONS } from "./fixtures/destinations";

describe("dish kinds", () => {
  it("reads each dish the way the itinerary does", () => {
    expect(kindsOf("Himachali dham")).toEqual(["veg"]);
    expect(kindsOf("Goan fish thali")).toEqual(["nonveg"]);
    expect(kindsOf("Bebinca")).toEqual(["sweet"]);
    expect(kindsOf("Masala chai tea")).toEqual(["sweet"]);
    expect(kindsOf("Momos & thukpa").sort()).toEqual(["nonveg", "veg"]); // served both ways
  });

  it("counts what is there and says what is missing", () => {
    const c = dishCoverage(["Petha", "Bedai & jalebi", "Mughlai biryani"]);
    expect(c.count).toEqual({ veg: 0, nonveg: 1, sweet: 2 });
    expect(c.missing).toEqual(["veg"]);
    expect(c.ok).toBe(false);
    expect(dishCoverage(["Dal baati", "Chicken tikka", "Lassi"]).ok).toBe(true);
    expect(dishCoverage(["", "  "]).missing).toEqual(["veg", "nonveg", "sweet"]);
  });

  it("extra dishes beyond 1 or 2 are fine", () => {
    expect(dishCoverage(["Dal baati", "Poha", "Thali", "Chicken tikka", "Mutton curry", "Lassi", "Jalebi", "Chai tea"]).ok).toBe(true);
  });

  it("picks one suggested dish for each missing kind and skips repeats", () => {
    const have = ["Petha", "Mughlai biryani"]; // no veg
    const add = fillMissingDishes(have, ["petha", "Chicken tikka", "Dal baati", "Poha", "Lassi"]);
    expect(add).toEqual(["Dal baati"]);
    expect(dishCoverage([...have, ...add]).ok).toBe(true);
    expect(fillMissingDishes(["Dal baati", "Chicken tikka", "Lassi"], ["Poha"])).toEqual([]);
  });
});

describe("saving needs a veg, a non-veg and a sweet, snack or drink dish", () => {
  const ok = TEST_DESTINATIONS[0];
  const issues = (eat: string[]) => { const r = destinationWriteSchema.safeParse({ ...ok, eat }); return r.success ? [] : r.error.issues.filter((i) => i.path[0] === "eat").map((i) => i.message); };

  it("accepts a balanced list", () => expect(issues(["Dal baati", "Chicken tikka", "Lassi"])).toEqual([]));
  it("refuses a list with no vegetarian dish, and says so", () => {
    const m = issues(["Petha", "Bedai & jalebi", "Mughlai biryani"]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatch(/veg/);
  });
  it("names every missing kind", () => expect(issues(["Dal baati", "Poha", "Thali"])[0]).toMatch(/non-veg.*sweet|sweet.*non-veg/));
  it("shows the gap on the overview", () => {
    expect(gaps("destination", { ...ok, eat: ["Petha", "Mughlai biryani", "Jalebi"] } as unknown as Item)).toContain("no vegetarian dish");
    expect(gaps("destination", ok as unknown as Item).some((g) => /dish|sweet/.test(g))).toBe(false);
  });
  it("tells the admin when the AI left a kind out", () => {
    const { notes } = sanitizeDraft({ eat: ["Dal baati", "Poha", "Thali"] }, { vibeIds: [], intl: false });
    expect(notes.join(" ")).toMatch(/left out/);
    expect(sanitizeDraft({ eat: ["Dal baati", "Chicken tikka", "Lassi"] }, { vibeIds: [], intl: false }).notes.join(" ")).not.toMatch(/left out/);
  });
});