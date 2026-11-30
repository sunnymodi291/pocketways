import { describe, expect, it } from "vitest";
import { addDaysStr, diffDays } from "@/lib/reminder-dates";
import { layout } from "@/lib/email";
import { unsubscribeUrl, validUnsubscribe } from "@/lib/unsubscribe";

describe("reminder dates", () => {
  it("counts whole days between two dates", () => {
    expect(diffDays("2027-03-22", "2027-03-21")).toBe(1);
    expect(diffDays("2027-03-01", "2027-03-31")).toBe(-30);
    expect(diffDays("2027-01-01", "2027-01-01")).toBe(0);
  });
  it("adds days across month and year ends", () => {
    expect(addDaysStr("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysStr("2027-02-27", 2)).toBe("2027-03-01");
  });
});

describe("unsubscribe links", () => {
  it("accept their own token and reject anything else", () => {
    const url = new URL(unsubscribeUrl("user-1"));
    const t = url.searchParams.get("t")!;
    expect(validUnsubscribe("user-1", t)).toBe(true);
    expect(validUnsubscribe("user-2", t)).toBe(false);
    expect(validUnsubscribe("user-1", t.slice(1) + "x")).toBe(false);
  });
});

describe("email layout", () => {
  const spec = {
    preheader: "Day 1 is arrive",
    eyebrow: "Trip reminder",
    heading: "Goa starts <tomorrow>",
    name: "Asha",
    intro: ["Rain & sun"],
    blocks: [
      { type: "summary" as const, title: "Your trip", rows: [["Dates", "Fri 25 Dec"]] as [string, string][] },
      { type: "weather" as const, title: "Forecast", days: [{ label: "Fri 25", icon: "☀️", hi: 31, lo: 22, rain: 70, flag: true }] },
      { type: "timeline" as const, title: "Day 1", rows: [{ label: "Morning", text: "Train to Goa" }] },
      { type: "note" as const, tone: "warn" as const, text: "Carry a rain jacket" },
    ],
    cta: { label: "Open", href: "https://x.test/?a=1&b=2" },
    unsubscribe: "https://x.test/u",
  };
  it("is personal, escapes text and always carries the unsubscribe link", () => {
    const m = layout(spec);
    expect(m.html).toContain("Hi Asha,");
    expect(m.text).toContain("Hi Asha,");
    expect(m.html).not.toContain("<tomorrow>");
    expect(m.html).toContain("Rain &amp; sun");
    expect(m.html).toContain("https://x.test/u");
    expect(m.text).toContain("https://x.test/u");
  });
  it("falls back to a neutral greeting when there is no name", () => {
    expect(layout({ ...spec, name: undefined }).html).toContain("Hi there,");
  });
  it("renders every block type in both versions", () => {
    const m = layout(spec);
    for (const bit of ["Fri 25 Dec", "70% rain", "Train to Goa", "Carry a rain jacket"]) { expect(m.html).toContain(bit); }
    for (const bit of ["Dates: Fri 25 Dec", "70% rain", "Morning: Train to Goa", "Carry a rain jacket"]) { expect(m.text).toContain(bit); }
  });
});