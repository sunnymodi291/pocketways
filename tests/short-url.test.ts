import { describe, expect, it } from "vitest";
import { parseShortHash, shortHash } from "@/lib/store";

describe("short address", () => {
  it("shows only the trip, or results", () => {
    expect(shortHash("goa")).toBe("#goa");
    expect(shortHash(null)).toBe("#results");
  });
  it("reads back a known trip or results, nothing else", () => {
    expect(parseShortHash("#goa")).toBe("goa");
    expect(parseShortHash("#results")).toBe("results");
    expect(parseShortHash("#nowhere")).toBeNull();
    expect(parseShortHash("#from=delhi&trip=goa")).toBeNull();
    expect(parseShortHash("#poll=abcd1234")).toBeNull();
  });
});
