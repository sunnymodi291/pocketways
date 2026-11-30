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
  it("escapes text and always carries the unsubscribe link", () => {
    const m = layout({ heading: "Hi <b>", lines: ["a & b"], cta: { label: "Open", href: "https://x.test/?a=1&b=2" }, unsubscribe: "https://x.test/u" });
    expect(m.html).not.toContain("<b>");
    expect(m.html).toContain("a &amp; b");
    expect(m.html).toContain("https://x.test/u");
    expect(m.text).toContain("https://x.test/u");
  });
});