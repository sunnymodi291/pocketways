import { describe, expect, it } from "vitest";
import { convert, moneyFor } from "@/lib/travel-notes";

describe("travel notes", () => {
  it("finds the money for a country however it is typed", () => {
    expect(moneyFor("Thailand")?.code).toBe("THB");
    expect(moneyFor("  UAE ")?.code).toBe("AED");
    expect(moneyFor("Dubai")?.code).toBe("AED");
    expect(moneyFor("France")?.code).toBe("EUR");
    expect(moneyFor("Bali")?.code).toBe("IDR");
    expect(moneyFor("Narnia")).toBeNull();
    expect(moneyFor(undefined)).toBeNull();
  });

  it("rounds converted amounts so a rough rate doesn't look exact", () => {
    expect(convert(1000, 0.4123)).toBe(410);
    expect(convert(10000, 0.4123)).toBe(4120);
    expect(convert(10000, 190.77)).toBe(1908000);
    expect(convert(1000, 0.0108)).toBe(11);
  });
});
