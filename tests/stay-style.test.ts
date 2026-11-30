import { describe, expect, it } from "vitest";
import { editKey } from "@/lib/edits";
import { destOf, evaluate, guideState, itinerary } from "@/lib/engine";

const plan = (stay: "hostel" | "budget" | "mid" | "luxury") => {
  const s = guideState({ from: "delhi", days: 4, month: 12, stay });
  return itinerary(s, evaluate(s, destOf("goa")!));
};
const text = (p: ReturnType<typeof plan>) => JSON.stringify(p);

describe("stay style flows into the itinerary", () => {
  it("each style gives a different plan", () => {
    const all = (["hostel", "budget", "mid", "luxury"] as const).map((t) => text(plan(t)));
    expect(new Set(all).size).toBe(4);
  });

  it("check-in names the kind of stay", () => {
    expect(text(plan("hostel"))).toContain("hostel");
    expect(text(plan("luxury"))).toContain("luxury hotel");
  });

  it("daily spend rises with the stay style", () => {
    expect(plan("luxury")[1].spend).toBeGreaterThan(plan("hostel")[1].spend);
  });

  it("edited plans are kept per stay style, and budget keeps the old key", () => {
    expect(editKey("goa", "delhi", 4)).toBe("goa|delhi|4");
    expect(editKey("goa", "delhi", 4, "budget")).toBe("goa|delhi|4");
    expect(editKey("goa", "delhi", 4, "luxury")).not.toBe(editKey("goa", "delhi", 4, "hostel"));
  });
});
