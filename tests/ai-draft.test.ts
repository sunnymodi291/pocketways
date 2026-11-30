import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { groqCall, groqJson } from "@/lib/ai";
import { draftDestination, parseTrending, sanitizeDraft } from "@/lib/ai-draft";
import { TEST_DESTINATIONS } from "./fixtures/destinations";
import { destinationSchema } from "@/lib/destination-schema";
import { fromForm, toForm, type Item } from "@/components/admin/fields";
import { evaluate, guideState, itinerary } from "@/lib/engine";
import type { Destination } from "@/lib/types";

const vibeIds = ["beach", "mountains", "heritage"];
const good = {
  desc: "Boulders, temples and a river ride in the old Vijayanagara capital.",
  tags: ["heritage", "Beach", "party"], for: ["friends", "Solo", "pets"], clim: "plain",
  stay: 1180, food: 520, local: 800, act: 300, rail: 13, air: null, iata: "hbx", rating: 4.9,
  hl: ["Virupaksha Temple", "Vittala Temple and the stone chariot", "Hemakuta Hill sunset", "Coracle ride on the Tungabhadra"],
  eat: ["Jolada rotti meals", "Mirchi bajji", "Egg bhurji", "Filter coffee"],
  tips: ["Rent a bicycle or scooter", "Start early; it gets hot"], skip: ["Unlicensed guides"], near: "Anegundi (30 min)",
  kids: true, easy: "yes", offbeat: true,
};

describe("AI draft cleaning", () => {
  it("keeps good values, rounds costs, and drops anything invalid", () => {
    const { fill } = sanitizeDraft(good, { vibeIds, intl: false });
    expect(fill.tags).toEqual(["heritage", "beach"]); // only known vibes, lower case
    expect(fill.for).toEqual(["friends", "solo"]);
    expect(fill.stay).toBe("1200"); // nearest 50
    expect(fill.rating).toBe("4.9");
    expect(fill.rail).toBe("13");
    expect(fill.air).toBe(""); // null = no flight option
    expect(fill.iata).toBe("HBX");
    expect(fill.kids).toBe(true);
    expect(fill.easy).toBeUndefined(); // only a real true counts
    expect(fill.visa).toBeUndefined(); // not abroad
  });

  it("clamps silly numbers and ignores junk", () => {
    const { fill } = sanitizeDraft({ stay: 9_999_999, food: -5, rating: 9, clim: "swamp", hl: "not a list", iata: "TOOLONG" }, { vibeIds, intl: false });
    expect(Number(fill.stay)).toBeLessThanOrEqual(15000);
    expect(Number(fill.food)).toBeGreaterThanOrEqual(100);
    expect(fill.rating).toBe("5");
    expect(fill.clim).toBeUndefined();
    expect(fill.hl).toBeUndefined();
    expect(fill.iata).toBeUndefined();
  });

  it("warns when there is too little for a day-by-day plan", () => {
    const { notes } = sanitizeDraft({ hl: ["One"], eat: ["A", "B"] }, { vibeIds, intl: false });
    expect(notes.join(" ")).toMatch(/highlights/);
    expect(notes.join(" ")).toMatch(/dishes/);
  });

  it("allows abroad costs and visa notes only for places abroad", () => {
    const { fill } = sanitizeDraft({ stay: 9000, visaEasy: true, visa: "e-visa online" }, { vibeIds, intl: true });
    expect(fill.stay).toBe("9000");
    expect(fill.visaEasy).toBe(true);
    expect(fill.visa).toBe("e-visa online");
  });

  it("a drafted destination gets a full day-by-day plan with veg and non-veg meals, and a cost", () => {
    const base = TEST_DESTINATIONS[0] as unknown as Item;
    const { fill } = sanitizeDraft(good, { vibeIds, intl: false });
    const d = fromForm("destination", { ...toForm("destination", { ...base, id: "hampi", name: "Hampi" }), ...fill }) as unknown as Destination;
    const st = guideState({ from: "delhi", days: 4, month: 12 });
    const ev = evaluate(st, d);
    expect(ev.cost.total).toBeGreaterThan(0);
    const plan = itinerary(st, ev);
    expect(plan).toHaveLength(4);
    for (const day of plan) expect(day.slots.length).toBeGreaterThan(2);
    const meals = plan.flatMap((p) => p.slots).filter((s) => s.meal);
    expect(meals.length).toBeGreaterThan(0);
    for (const m of meals) { expect(m.meal!.veg.length).toBeGreaterThan(0); expect(m.meal!.nonveg.length).toBeGreaterThan(0); }
    expect(JSON.stringify(plan)).toContain("Virupaksha Temple");
  });

  it("a cleaned draft turns into an item the server accepts", () => {
    const base = TEST_DESTINATIONS[0] as unknown as Item;
    const { fill } = sanitizeDraft(good, { vibeIds, intl: false });
    const form = { ...toForm("destination", { ...base, id: "hampi", name: "Hampi" }), ...fill };
    expect(destinationSchema.safeParse(fromForm("destination", form)).success).toBe(true);
  });
});

describe("trending suggestions", () => {
  const existing = [{ id: "goa", name: "Goa" }, { id: "srilanka", name: "Sri Lanka" }];
  it("drops places we already have, duplicates and malformed rows", () => {
    const out = parseTrending({ destinations: [
      { name: "Goa", region: "Goa", countryCode: "in", why: "x", season: "Nov-Feb" },
      { name: "sri-lanka" },
      { name: "Gokarna", region: "Karnataka", countryCode: "in", why: "Quiet beaches", season: "Oct-Mar" },
      { name: "Gokarna" },
      { region: "no name" },
      "junk",
    ] }, existing);
    expect(out).toEqual([{ name: "Gokarna", region: "Karnataka", countryCode: "IN", why: "Quiet beaches", season: "Oct-Mar" }]);
  });
  it("copes with nonsense", () => {
    expect(parseTrending(null, existing)).toEqual([]);
    expect(parseTrending({ destinations: "nope" }, existing)).toEqual([]);
  });
});

describe("talking to the AI", () => {
  const oldKey = process.env.GROQ_API_KEY;
  beforeEach(() => { vi.restoreAllMocks(); });
  afterEach(() => { process.env.GROQ_API_KEY = oldKey; vi.unstubAllGlobals(); });

  it("does nothing without a key", async () => {
    delete process.env.GROQ_API_KEY;
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await groqJson("s", "u")).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("sends the key and returns the parsed JSON", async () => {
    process.env.GROQ_API_KEY = "test-key";
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(good) } }] }) });
    vi.stubGlobal("fetch", f);
    const out = await draftDestination({ name: "Hampi", state: "Karnataka", intl: false }, { vibeIds });
    expect("fill" in out && out.fill.near).toBe("Anegundi (30 min)");
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toContain("api.groq.com");
    expect((init as RequestInit).headers).toMatchObject({ Authorization: "Bearer test-key" });
    expect(JSON.parse(String((init as RequestInit).body)).response_format).toEqual({ type: "json_object" });
  });

  it("says why: bad key, rate limit, or a retired model that is then replaced by the next one", async () => {
    process.env.GROQ_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }));
    expect(await groqCall("s", "u")).toEqual({ error: expect.stringMatching(/rejected the API key/) });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({}) }));
    expect(await groqCall("s", "u")).toEqual({ error: expect.stringMatching(/rate limit/) });
    const f = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: { message: "model has been decommissioned" } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: "{\"a\":1}" } }] }) });
    vi.stubGlobal("fetch", f);
    expect(await groqCall("s", "u")).toEqual({ data: { a: 1 } });
    expect(f).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String((f.mock.calls[0][1] as RequestInit).body)).model).not.toBe(JSON.parse(String((f.mock.calls[1][1] as RequestInit).body)).model);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: { message: "bad thing" } }) }));
    expect(await groqCall("s", "u")).toEqual({ error: expect.stringContaining("bad thing") });
  });

  it("returns null when the service fails or answers with something that is not JSON", async () => {
    process.env.GROQ_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    expect(await groqJson("s", "u")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: "sorry, no" } }] }) }));
    expect(await groqJson("s", "u")).toBeNull();
  });
});