import { describe, expect, it } from "vitest";
import { guessClimate, km, nearestAirport, seasons, slugify, suggestDestination, suggestOrigin, suggestTags, uniqueId, type MonthlyClimate, type PlaceCandidate } from "@/lib/place-suggest";
import { TEST_DESTINATIONS, TEST_ORIGINS } from "./fixtures/destinations";

const known = [...TEST_ORIGINS, ...TEST_DESTINATIONS];
// a place with a hot, wet monsoon (Jun-Sep) and mild winters
const monsoon: MonthlyClimate = {
  temp: [22, 24, 28, 31, 32, 29, 27, 27, 27, 27, 25, 23],
  rain: [5, 5, 10, 20, 60, 520, 640, 520, 340, 120, 30, 10],
};
const hampi: PlaceCandidate = { name: "Hampi", admin1: "Karnataka", country: "India", countryCode: "IN", lat: 15.335, lng: 76.46, elevation: 480 };
const bali: PlaceCandidate = { name: "Bali", admin1: "Bali", country: "Indonesia", countryCode: "ID", lat: -8.34, lng: 115.09, elevation: 20 };

describe("place helpers", () => {
  it("makes tidy ids and avoids clashes", () => {
    expect(slugify("Kasol & Tosh!")).toBe("kasol-tosh");
    expect(slugify("Zürich")).toBe("zurich");
    expect(uniqueId("Goa", "IN", [])).toBe("goa");
    expect(uniqueId("Goa", "IN", ["goa"])).toBe("goa-in");
    expect(uniqueId("Goa", "IN", ["goa", "goa-in"])).toBe("goa-2");
  });

  it("measures distance", () => {
    expect(Math.round(km({ lat: 28.6139, lng: 77.209 }, { lat: 19.076, lng: 72.8777 }))).toBeGreaterThan(1100);
    expect(km({ lat: 10, lng: 10 }, { lat: 10, lng: 10 })).toBe(0);
  });

  it("finds the closest known airport", () => {
    const a = nearestAirport({ lat: 15.4, lng: 73.9 }, known)!;
    expect(a.iata).toBe("GOI");
    expect(a.km).toBeLessThan(40);
    expect(nearestAirport({ lat: 0, lng: 0 }, [])).toBeNull();
  });

  it("picks good months and months to avoid from the weather", () => {
    const s = seasons(monsoon);
    expect(s.best.length).toBeGreaterThanOrEqual(3);
    expect(s.best).toContain(12);
    expect(s.best).not.toContain(7);
    expect(s.avoid).toContain(7);
    expect(s.avoid.every((m) => !s.best.includes(m))).toBe(true);
  });

  it("guesses the climate from height and rain", () => {
    expect(guessClimate(3500, null)).toBe("high");
    expect(guessClimate(1800, null)).toBe("hill");
    expect(guessClimate(100, { temp: Array(12).fill(30), rain: Array(12).fill(10) })).toBe("desert");
    expect(guessClimate(100, { temp: Array(12).fill(28), rain: Array(12).fill(180) })).toBe("trop");
    expect(guessClimate(undefined, null)).toBe("plain");
  });
});

describe("suggestions for a new place", () => {
  it("fills a destination in India from its location", () => {
    const s = suggestDestination(hampi, monsoon, known, ["goa"]);
    expect(s.fill).toMatchObject({ id: "hampi", name: "Hampi", state: "Karnataka", intl: false, lat: "15.335", lng: "76.46" });
    expect(s.fill.country).toBeUndefined();
    expect(Array.isArray(s.fill.best) && (s.fill.best as number[]).length).toBeGreaterThan(0);
    expect(Number(s.fill.stay)).toBeGreaterThan(0);
    expect(s.notes.some((n) => /costs/i.test(n))).toBe(true);
  });

  it("marks a place abroad and sets the country and higher starting costs", () => {
    const s = suggestDestination(bali, monsoon, known, []);
    expect(s.fill).toMatchObject({ intl: true, country: "Indonesia" });
    expect(Number(s.fill.stay)).toBeGreaterThan(3000);
    expect(s.fill.iata).toBeUndefined(); // too far from any known airport to guess
  });

  it("fills the nearest airport from a full airport list, when it is within reach", () => {
    const airports = [
      { iata: "HBX", name: "Hubli Airport", lat: 15.3587, lng: 75.0861 },
      { iata: "BLR", name: "Bengaluru Airport", lat: 13.1986, lng: 77.7066 },
    ];
    const s = suggestDestination(hampi, monsoon, airports, [], 150);
    expect(s.fill.iata).toBe("HBX");
    expect(Number(s.fill.air)).toBeGreaterThan(50);
    expect(s.notes.join(" ")).toMatch(/Hubli/);
    // the same list with a tighter reach only mentions it
    expect(suggestDestination(hampi, monsoon, airports, [], 30).fill.iata).toBeUndefined();
  });

  it("suggests vibes from height, climate and what the neighbours are known for", () => {
    const vibes = ["beach", "mountains", "snow", "heritage", "nature", "adventure"];
    const goaLike = [
      { lat: 15.5, lng: 73.8, tags: ["beach", "nature"] },
      { lat: 15.0, lng: 74.0, tags: ["beach", "heritage"] },
      { lat: 14.5, lng: 74.3, tags: ["beach"] },
      { lat: 28.6, lng: 77.2, tags: ["heritage"] }, // far away, ignored
    ];
    expect(suggestTags({ lat: 15.2, lng: 73.9 }, "beach", goaLike, vibes)).toEqual(["beach"]);
    expect(suggestTags({ lat: 32.2, lng: 77.2, elevation: 2800 }, "hill", [], vibes)).toEqual(["mountains", "nature", "snow"]);
    expect(suggestTags({ lat: 0, lng: 0 }, "plain", [], vibes)).toEqual(["nature"]); // never empty when a fallback exists
    expect(suggestTags({ lat: 0, lng: 0, elevation: 3000 }, "high", [], ["heritage"])).toEqual([]); // only vibes that exist
  });

  it("puts vibes into a new destination when it is given the neighbours", () => {
    const s = suggestDestination(hampi, monsoon, known, [], 60, { vibeIds: ["heritage", "nature", "beach"], destinations: TEST_DESTINATIONS });
    expect(Array.isArray(s.fill.tags) && (s.fill.tags as string[]).length).toBeGreaterThan(0);
    expect(s.notes.join(" ")).toMatch(/Vibes set to/);
  });

  it("still works when the weather could not be looked up", () => {
    const s = suggestDestination(hampi, null, known, []);
    expect(s.fill.best).toBeUndefined();
    expect(s.notes.some((n) => /best months/i.test(n))).toBe(true);
  });

  it("fills a home city and its airport when one is close", () => {
    const s = suggestOrigin({ name: "Navi Mumbai", admin1: "Maharashtra", country: "India", countryCode: "IN", lat: 19.03, lng: 73.03 }, known, ["mumbai"]);
    expect(s.fill).toMatchObject({ id: "navi-mumbai", name: "Navi Mumbai", iata: "BOM" });
  });
});