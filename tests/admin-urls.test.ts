import { describe, expect, it } from "vitest";
import { regionOf } from "@/components/admin/region";
import { SLUG, hrefOf, keyOfHash, keyOfPath, keyOfSlug, type Key } from "@/components/admin/sections";

describe("admin addresses", () => {
  const keys = Object.keys(SLUG) as Key[];
  it("every section has its own clean address", () => {
    expect(new Set(keys.map(hrefOf)).size).toBe(keys.length);
    expect(hrefOf("overview")).toBe("/admin");
    expect(hrefOf("origins")).toBe("/admin/cities");
    expect(hrefOf("shares")).toBe("/admin/shared-links");
    for (const h of keys.map(hrefOf)) expect(h).toMatch(/^\/admin(\/[a-z-]+)?$/);
  });
  it("an address leads back to its section", () => {
    for (const k of keys) expect(keyOfPath(hrefOf(k))).toBe(k);
    expect(keyOfPath("/admin/")).toBe("overview");
    expect(keyOfPath("/admin/nonsense")).toBe("overview");
  });
  it("only real sections are accepted", () => {
    expect(keyOfSlug("polls")).toBe("polls");
    expect(keyOfSlug("")).toBe("overview");
    expect(keyOfSlug("cities")).toBe("origins");
    expect(keyOfSlug("origins")).toBeNull();
    expect(keyOfSlug("../etc")).toBeNull();
  });
  it("older # addresses still map to a section", () => {
    expect(keyOfHash("#polls")).toBe("polls");
    expect(keyOfHash("#shares")).toBe("shares");
    expect(keyOfHash("#nope")).toBeNull();
    expect(keyOfHash("")).toBeNull();
  });
});
describe("region label", () => {
  it("does not repeat a name that is the same for region and country", () => {
    expect(regionOf({ id: "bali", state: "Indonesia", country: "Indonesia" })).toBe("Indonesia");
    expect(regionOf({ id: "bali", state: "Bali", country: "Indonesia" })).toBe("Bali, Indonesia");
    expect(regionOf({ id: "hampi", state: "Karnataka" })).toBe("Karnataka");
    expect(regionOf({ id: "x" })).toBe("");
  });
});
