import { beforeAll, describe, expect, it } from "vitest";
import { setCatalog } from "@/lib/catalog-store";
import { buildPrompt, mentioned, parseReply, sanitizeMessages } from "@/lib/chat";
import type { Destination } from "@/lib/types";

const dest = (id: string, name: string, extra: Partial<Destination> = {}): Destination => ({
  id, name, state: "Goa", lat: 15.3, lng: 74, tags: ["beach"], for: ["friends"], clim: "beach", best: [11, 12, 1], avoid: [6, 7], stay: 1500, food: 500, local: 600, act: 300, rail: 20, air: 30, rating: 4.5, desc: "Sun and sand.", hl: ["Baga"], eat: ["Fish curry"], tips: ["Rent a scooter."], skip: ["Peak Dec 31"], near: "Panaji", ...extra,
});
beforeAll(() => setCatalog({ destinations: [dest("goa", "Goa"), dest("manali", "Manali", { clim: "hill", tags: ["hills"] })], origins: [{ id: "mumbai", name: "Mumbai", lat: 19, lng: 72.8 }], vibes: [{ id: "beach", label: "Beaches" }] } as never));

describe("sanitizeMessages", () => {
  it("keeps the last few, trims, and starts with a user message", () => {
    const raw = [{ role: "assistant", text: "hi" }, ...Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: "x".repeat(600) + i }))];
    const m = sanitizeMessages(raw);
    expect(m.length).toBeLessThanOrEqual(8);
    expect(m[0].role).toBe("user");
    expect(m.every((x) => x.text.length <= 400)).toBe(true);
  });
  it("drops junk", () => { expect(sanitizeMessages("x")).toEqual([]); expect(sanitizeMessages([{ role: "system", text: "hi" }, null, { role: "user", text: "" }])).toEqual([]); });
});

describe("prompt", () => {
  it("finds places named in the question", () => { expect(mentioned([{ role: "user", text: "Is goa good in July?" }]).map((d) => d.id)).toEqual(["goa"]); });
  it("gives full facts only for the places discussed", () => {
    const p = buildPrompt([{ role: "user", text: "Tell me about Manali" }], { from: "mumbai", days: 4, month: 12 });
    expect(p.system).toContain("goa: Goa");
    expect(p.system).toContain("Full facts for the places being discussed:\nManali");
    expect(p.system).not.toContain("Sun and sand.\nBest months: Nov Dec Jan. Avoid: Jun Jul. Climate: beach");
    expect(p.user).toBe("User: Tell me about Manali");
  });
});

describe("parseReply", () => {
  it("keeps a short reply, real places and valid filters", () => {
    const r = parseReply({ reply: "Go in December.", places: ["goa", "nowhere"], filters: { month: 12, days: 99, from: "mumbai" } }, { origins: [{ id: "mumbai", name: "Mumbai" }], vibes: [] });
    expect(r).toEqual({ reply: "Go in December.", places: ["goa"], filters: { month: 12, from: "mumbai" } });
  });
  it("rejects an empty or missing reply", () => { expect(parseReply({ reply: "" })).toBeNull(); expect(parseReply(null)).toBeNull(); });
});

import { fareMonth, intentOf, plainLinks } from "@/lib/chat";
import { forecastLines, wmoWord } from "@/lib/forecast";

describe("what they are asking about", () => {
  it("spots weather and booking questions", () => {
    expect(intentOf("What is the weather in Manali tomorrow?").weather).toBe(true);
    expect(intentOf("cost of flight today for shimla from mumbai")).toMatchObject({ flight: true, links: true, weather: true });
    expect(intentOf("any good hotel in goa").stay).toBe(true);
    expect(intentOf("Is Goa good in July?").links).toBe(false);
  });
  it("gives price-check links for what was asked, and none for plain questions", () => {
    const goa = mentioned([{ role: "user", text: "goa" }])[0];
    const flights = plainLinks(goa, { from: "mumbai", month: 12 }, "flights to goa");
    expect(flights.length).toBeGreaterThan(0);
    expect(flights.every((l) => /^https:\/\//.test(l.href) && !l.sponsored)).toBe(true);
    expect(flights.some((l) => /^Flights/.test(l.label))).toBe(true);
    expect(flights.some((l) => /Hotels/.test(l.label))).toBe(false);
    expect(plainLinks(goa, { from: "mumbai", month: 12 }, "hotels in goa").some((l) => /Hotels/.test(l.label))).toBe(true);
    expect(plainLinks(goa, { from: "mumbai", month: 12 }, "book goa").length).toBeGreaterThan(2);
  });
  it("picks the next time a month comes round for a fare lookup", () => {
    expect(fareMonth(1, new Date("2026-12-11"))).toBe("2027-01");
    expect(fareMonth(12, new Date("2026-12-11"))).toBe("2026-12");
  });
});

describe("live forecast text", () => {
  it("names weather codes and writes one line per day", () => {
    expect(wmoWord(0)).toBe("clear");
    expect(wmoWord(63)).toBe("rain");
    expect(wmoWord(95)).toBe("thunderstorm");
    const l = forecastLines({ time: ["2026-12-11", "2026-12-12"], weather_code: [0, 61], temperature_2m_max: [24.4, 22], temperature_2m_min: [12, 11.6], precipitation_probability_max: [5, 70] });
    expect(l).toHaveLength(2);
    expect(l[1]).toMatch(/rain, 12 to 22°C, rain chance 70%/);
    expect(forecastLines(undefined)).toEqual([]);
  });
});

import { mergeMessages } from "@/lib/chat-store";

describe("joining two copies of a chat", () => {
  const now = Date.parse("2026-12-11T10:00:00Z");
  const m = (role: string, text: string, mins: number) => ({ role, text, at: now - mins * 60_000 });
  it("keeps every message once, in time order", () => {
    const phone = [m("user", "hi", 10), m("assistant", "hello", 9)];
    const laptop = [m("user", "hi", 10), m("assistant", "hello", 9), m("user", "goa?", 5)];
    expect(mergeMessages(phone, laptop, now).map((x) => x.text)).toEqual(["hi", "hello", "goa?"]);
    expect(mergeMessages(laptop, phone, now)).toHaveLength(3);
  });
  it("drops anything older than a week and caps the length", () => {
    expect(mergeMessages([{ role: "user", text: "old", at: now - 8 * 86400_000 }], [], now)).toEqual([]);
    const many = Array.from({ length: 60 }, (_, i) => m("user", "q" + i, 100 - i));
    expect(mergeMessages(many, [], now)).toHaveLength(40);
  });
});

import { localReply, shortlist } from "@/lib/chat";

describe("saving tokens", () => {
  it("answers greetings and thanks without the AI, and leaves real questions to it", () => {
    expect(localReply("hello")).toMatch(/Waymate/);
    expect(localReply("Thanks!")).toMatch(/welcome/i);
    expect(localReply("your name")).toBe("I'm Waymate!");
    expect(localReply("are you a boy or a girl?")).toMatch(/no gender/);
    expect(localReply("is goa good in july")).toBeNull();
    expect(localReply("hola")).toBeNull();
    expect(localReply("नमस्ते")).toBeNull();
    expect(localReply("hello can you plan a trip to goa for 4 days with my family")).toBeNull();
  });
  it("shows the model a short list that starts with the places named", () => {
    const list = shortlist([{ role: "user", text: "tell me about manali" }], { month: 12 }, 1);
    expect(list.map((d) => d.id)).toEqual(["manali"]);
    expect(shortlist([{ role: "user", text: "beaches in december" }], {}, 5).length).toBeLessThanOrEqual(5);
  });
  it("keeps the prompt small however many places exist", () => {
    const p = buildPrompt([{ role: "user", text: "where should I go?" }], { month: 12 });
    expect(p.system).toMatch(/shortlist/);
  });
});
