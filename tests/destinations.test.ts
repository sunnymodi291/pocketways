import { afterEach, describe, expect, it } from "vitest";
import { DESTINATIONS, SEED_DESTINATIONS, setDestinations } from "@/lib/data";
import { destinationSchema, parseDestination } from "@/lib/destination-schema";
import { destOf } from "@/lib/engine";

describe("destination data", () => {
  it("every built-in destination passes the schema the database and admin page use", () => {
    for (const d of SEED_DESTINATIONS) {
      const r = destinationSchema.safeParse(d);
      expect(r.success, `${d.id}: ${r.success ? "" : r.error.issues[0]?.path.join(".") + " " + r.error.issues[0]?.message}`).toBe(true);
    }
  });

  it("ids are unique", () => {
    expect(new Set(SEED_DESTINATIONS.map((d) => d.id)).size).toBe(SEED_DESTINATIONS.length);
  });

  it("rejects bad rows instead of crashing", () => {
    expect(parseDestination({ id: "x" })).toBeNull();
    expect(parseDestination({ ...SEED_DESTINATIONS[0], lat: 999 })).toBeNull();
    expect(parseDestination({ ...SEED_DESTINATIONS[0], id: "Bad Id" })).toBeNull();
  });
});

describe("live destination list", () => {
  afterEach(() => setDestinations(SEED_DESTINATIONS));

  it("setDestinations swaps what the engine sees, in place", () => {
    const first = SEED_DESTINATIONS[0];
    setDestinations([{ ...first, name: "Renamed place" }]);
    expect(DESTINATIONS).toHaveLength(1);
    expect(destOf(first.id)?.name).toBe("Renamed place");
  });

  it("ignores an empty list so the site never ends up with no destinations", () => {
    setDestinations([]);
    expect(DESTINATIONS.length).toBe(SEED_DESTINATIONS.length);
  });
});