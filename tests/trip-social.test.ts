import { describe, expect, it } from "vitest";
import { MAX_BODY_CHARS, firstName, groupByDay, overRateLimit, relativeTime, shouldEmailOwner, validateComment } from "@/lib/trip-social-shared";

describe("validateComment", () => {
  it("trims and defaults to a whole-trip comment", () => {
    expect(validateComment({ body: "  Lovely plan  " }, 4)).toEqual({ ok: true, value: { body: "Lovely plan", kind: "comment", day: null } });
  });
  it("rejects empty or whitespace-only text", () => {
    expect(validateComment({ body: "   \n " }, 4).ok).toBe(false);
    expect(validateComment(null, 4).ok).toBe(false);
  });
  it("enforces the length limit", () => {
    expect(validateComment({ body: "a".repeat(MAX_BODY_CHARS) }, 4).ok).toBe(true);
    expect(validateComment({ body: "a".repeat(MAX_BODY_CHARS + 1) }, 4).ok).toBe(false);
  });
  it("accepts only known kinds", () => {
    expect(validateComment({ body: "x", kind: "suggestion" }, 4).ok).toBe(true);
    expect(validateComment({ body: "x", kind: "admin" }, 4).ok).toBe(false);
  });
  it("keeps the day inside the trip", () => {
    expect(validateComment({ body: "x", day: 4 }, 4)).toMatchObject({ ok: true, value: { day: 4 } });
    expect(validateComment({ body: "x", day: "2" }, 4)).toMatchObject({ ok: true, value: { day: 2 } });
    for (const d of [0, 5, 1.5, "abc"]) expect(validateComment({ body: "x", day: d }, 4).ok).toBe(false);
  });
  it("strips control characters but keeps line breaks", () => {
    expect(validateComment({ body: "a\u0000b\nc" }, 4)).toMatchObject({ value: { body: "ab\nc" } });
  });
});

describe("overRateLimit", () => {
  it("allows 10 an hour, then blocks", () => {
    expect(overRateLimit(9)).toBe(false);
    expect(overRateLimit(10)).toBe(true);
  });
});

describe("shouldEmailOwner", () => {
  it("emails for the first note by someone else in the hour", () => expect(shouldEmailOwner("u2", "owner", 0)).toBe(true));
  it("stays quiet when someone else already wrote in the hour", () => expect(shouldEmailOwner("u2", "owner", 1)).toBe(false));
  it("never emails the owner about their own note", () => expect(shouldEmailOwner("owner", "owner", 0)).toBe(false));
});

describe("groupByDay", () => {
  it("puts the whole trip first, then days in order, keeping order inside a group", () => {
    const g = groupByDay([{ day: 3, t: "a" }, { day: null, t: "b" }, { day: 1, t: "c" }, { day: 3, t: "d" }]);
    expect(g.map((x) => x.day)).toEqual([null, 1, 3]);
    expect(g[2].items.map((i) => i.t)).toEqual(["a", "d"]);
  });
  it("handles no comments", () => expect(groupByDay([])).toEqual([]));
});

describe("firstName and relativeTime", () => {
  it("shows a first name, with a fallback", () => {
    expect(firstName("Asha Rao")).toBe("Asha");
    expect(firstName("  ")).toBe("Traveller");
    expect(firstName(null)).toBe("Traveller");
  });
  it("words the age of a note", () => {
    expect(relativeTime(1000, 1030)).toBe("just now");
    expect(relativeTime(1000, 1000 + 300)).toBe("5 min ago");
    expect(relativeTime(1000, 1000 + 7200)).toBe("2 h ago");
    expect(relativeTime(1000, 1000 + 2 * 86400)).toBe("2 d ago");
  });
});
