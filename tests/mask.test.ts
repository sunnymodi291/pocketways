import { describe, expect, it } from "vitest";
import { maskEmail, maskName } from "@/lib/mask";

describe("masking", () => {
  it("hides most of an email but keeps its shape", () => {
    expect(maskEmail("sunny.mo@media.net")).toBe("s•••@m•••.net");
    expect(maskEmail("")).toBe("");
    expect(maskEmail("sunny.mo@media.net")).not.toContain("sunny");
  });
  it("keeps only the first letter of each name", () => {
    expect(maskName("Sunny Modi")).toBe("S••• M•••");
    expect(maskName("")).toBe("");
  });
});
