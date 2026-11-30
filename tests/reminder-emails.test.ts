import { describe, expect, it } from "vitest";
import { samples } from "./_email-samples";

describe("reminder emails are written for the person who gets them", () => {
  const s = samples();
  it("use the traveller's own name, destination, dates and route", () => {
    expect(s.asha.subject).toBe("Asha, Goa starts tomorrow");
    expect(s.asha.html).toContain("Hi Asha,");
    expect(s.asha.html).toContain("Goa, 4 days");
    expect(s.asha.html).toContain("Mumbai");
    expect(s.rohan.subject).toBe("Rohan, Manali starts tomorrow");
    expect(s.rohan.html).toContain("Manali, 5 days");
    expect(s.rohan.html).toContain("Delhi");
    expect(s.asha.html).not.toContain("Manali");
  });
  it("show the traveller's edited plan, and say so", () => {
    expect(s.rohan.html).toContain("Old Manali cafés");
    expect(s.rohan.text).toContain("Old Manali cafés");
    expect(s.rohan.html).toContain("plan you edited");
    expect(s.asha.html).not.toContain("plan you edited");
  });
  it("include the forecast only when there is one", () => {
    expect(s.asha.html).toContain("% rain");
    expect(s.rohan.html).not.toContain("% rain");
  });
  it("flag the bad weather days and give packing advice", () => {
    expect(s.weather.subject).toBe("Asha, weather heads-up for Goa");
    expect(s.weather.html).toContain("rain jacket");
    expect(s.weather.text).toContain("heads-up");
  });
  it("show the real fare numbers and drop the name when there is none", () => {
    expect(s.fare.subject).toBe("Rohan, fare dropped: Delhi to Goa");
    expect(s.fare.html).toContain("₹4,980");
    expect(s.fare.html).toContain("₹420"); // 5,400 minus 4,980
    expect(s.fare.html).toContain("Non-stop");
    expect(s.fareNoName.subject).toBe("fare dropped: Delhi to Manali");
    expect(s.fareNoName.html).toContain("Hi there,");
    expect(s.fareNoName.html).toContain("1 stop");
  });
  it("always end with a working unsubscribe link, in both versions", () => {
    for (const m of Object.values(s)) {
      expect(m.html).toContain("api/unsubscribe");
      expect(m.text).toContain("api/unsubscribe");
    }
  });
});