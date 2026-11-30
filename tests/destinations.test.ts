import { afterEach, describe, expect, it } from "vitest";
import { destinationSchema, originSchema, parseDestination, vibeSchema } from "@/lib/destination-schema";
import { DESTINATIONS, IATA, ORIGINS, VIBES, setCatalog } from "@/lib/catalog-store";
import { destOf, originOf } from "@/lib/engine";
import { TEST_CATALOG, TEST_DESTINATIONS, TEST_ORIGINS, TEST_VIBES } from "./fixtures/destinations";

describe("destination data", () => {
  it("the test destinations pass the schema the database and admin page use", () => {
    for (const d of TEST_DESTINATIONS) {
      const r = destinationSchema.safeParse(d);
      expect(r.success, `${d.id}: ${r.success ? "" : r.error.issues[0]?.path.join(".") + " " + r.error.issues[0]?.message}`).toBe(true);
    }
  });

  it("the test home cities and vibes pass their schemas too", () => {
    for (const o of TEST_ORIGINS) expect(originSchema.safeParse(o).success, o.id).toBe(true);
    for (const v of TEST_VIBES) expect(vibeSchema.safeParse(v).success, v.id).toBe(true);
    expect(originSchema.safeParse({ ...TEST_ORIGINS[0], iata: "del" }).success).toBe(false);
  });

  it("ids are unique", () => {
    expect(new Set(TEST_DESTINATIONS.map((d) => d.id)).size).toBe(TEST_DESTINATIONS.length);
  });

  it("rejects bad rows instead of crashing", () => {
    expect(parseDestination({ id: "x" })).toBeNull();
    expect(parseDestination({ ...TEST_DESTINATIONS[0], lat: 999 })).toBeNull();
    expect(parseDestination({ ...TEST_DESTINATIONS[0], id: "Bad Id" })).toBeNull();
  });
});

describe("live catalog", () => {
  afterEach(() => setCatalog(TEST_CATALOG));

  it("setCatalog swaps what the engine sees, in place", () => {
    const first = TEST_DESTINATIONS[0];
    setCatalog({ ...TEST_CATALOG, destinations: [{ ...first, name: "Renamed place" }] });
    expect(DESTINATIONS).toHaveLength(1);
    expect(destOf(first.id)?.name).toBe("Renamed place");
  });

  it("builds the airport lookup from the iata fields", () => {
    expect(IATA.mumbai).toBe("BOM");
    expect(IATA.goa).toBe("GOI");
    setCatalog({ ...TEST_CATALOG, origins: [{ id: "pune", name: "Pune", lat: 18.5, lng: 73.8, iata: "PNQ" }] });
    expect(IATA.mumbai).toBeUndefined();
    expect(IATA.pune).toBe("PNQ");
    expect(originOf("pune")?.name).toBe("Pune");
  });

  it("an empty catalog means nothing to show, not a crash", () => {
    setCatalog({ destinations: [], origins: [], vibes: [] });
    expect(DESTINATIONS).toHaveLength(0);
    expect(ORIGINS).toHaveLength(0);
    expect(VIBES).toHaveLength(0);
    expect(destOf("goa")).toBeUndefined();
  });
});