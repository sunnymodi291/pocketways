import { afterEach, describe, expect, it } from "vitest";
import { destinationSchema, parseDestination } from "@/lib/destination-schema";
import { DESTINATIONS, setDestinations } from "@/lib/destinations-store";
import { destOf } from "@/lib/engine";
import { TEST_DESTINATIONS } from "./fixtures/destinations";

describe("destination data", () => {
  it("the test destinations pass the schema the database and admin page use", () => {
    for (const d of TEST_DESTINATIONS) {
      const r = destinationSchema.safeParse(d);
      expect(r.success, `${d.id}: ${r.success ? "" : r.error.issues[0]?.path.join(".") + " " + r.error.issues[0]?.message}`).toBe(true);
    }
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

describe("live destination list", () => {
  afterEach(() => setDestinations(TEST_DESTINATIONS));

  it("setDestinations swaps what the engine sees, in place", () => {
    const first = TEST_DESTINATIONS[0];
    setDestinations([{ ...first, name: "Renamed place" }]);
    expect(DESTINATIONS).toHaveLength(1);
    expect(destOf(first.id)?.name).toBe("Renamed place");
  });

  it("an empty list means no destinations, not a crash", () => {
    setDestinations([]);
    expect(DESTINATIONS).toHaveLength(0);
    expect(destOf("goa")).toBeUndefined();
  });
});