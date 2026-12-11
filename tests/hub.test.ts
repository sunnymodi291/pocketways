import { describe, expect, it } from "vitest";
import { applyLock, cleanVote, HubError, inviteText, isDay, leader, parseNew, progress, tally, type HubData } from "@/lib/hub";

const base = (): HubData => ({ from: "mumbai", dests: ["goa", "coorg", "jaipur"], dates: [{ id: "d1", start: "2026-12-25", end: "2026-12-27" }, { id: "d2", start: "2027-01-23", end: "2027-01-26" }], votes: {}, locked: {} });

describe("parseNew", () => {
  it("builds a hub and numbers the date options", () => {
    const { title, data } = parseNew({ title: "  Goa gang  ", from: "mumbai", dests: ["goa", "goa", "coorg", "Bad Id!"], dates: [{ start: "2026-12-25", end: "2026-12-27" }, { start: "2026-12-25", end: "2026-12-27" }, { start: "2026-12-30", end: "2026-12-28" }, { start: "2026-02-30", end: "2026-03-01" }] });
    expect(title).toBe("Goa gang");
    expect(data.dests).toEqual(["goa", "coorg"]);
    expect(data.dates).toEqual([{ id: "d1", start: "2026-12-25", end: "2026-12-27" }]); // duplicate, reversed and impossible days are dropped
  });
  it("locks the place straight away when there is only one", () => expect(parseNew({ title: "t", from: "delhi", dests: ["goa"] }).data.locked.dest).toBe("goa"));
  it("asks for what is missing", () => {
    expect(() => parseNew({ from: "delhi", dests: ["goa"] })).toThrow(HubError);
    expect(() => parseNew({ title: "t", dests: ["goa"] })).toThrow(/starting/);
    expect(() => parseNew({ title: "t", from: "delhi", dests: [] })).toThrow(/place/);
  });
  it("checks real calendar days", () => { expect(isDay("2028-02-29")).toBe(true); expect(isDay("2027-02-29")).toBe(false); expect(isDay("2026-1-5")).toBe(false); });
});

describe("votes", () => {
  it("keeps only options that exist, and an empty vote withdraws", () => {
    const hub = base();
    expect(cleanVote(hub, { voter: "abcdef12", name: "Asha", dests: ["goa", "mars"], dates: ["d2", "d9"] }).vote).toMatchObject({ name: "Asha", dests: ["goa"], dates: ["d2"] });
    expect(cleanVote(hub, { voter: "abcdef12", dests: ["mars"] }).vote).toBeNull();
    expect(() => cleanVote(hub, { voter: "x", dests: ["goa"] })).toThrow(HubError);
  });
  it("tallies, ranks and names friends who gave no name", () => {
    const hub = base();
    hub.votes = { a: { name: "Asha", dests: ["goa", "coorg"], dates: ["d1"], at: 1 }, b: { name: "", dests: ["coorg"], dates: ["d1", "d2"], at: 2 }, c: { name: "Ravi", dests: ["coorg"], dates: [], at: 3 } };
    const t = tally(hub, "dests");
    expect(t.map((x) => [x.id, x.n])).toEqual([["coorg", 3], ["goa", 1], ["jaipur", 0]]);
    expect(t[0].names).toEqual(["Asha", "Friend 1", "Ravi"]);
    expect(leader(t)).toBe("coorg");
  });
  it("has no leader on a tie or with no votes", () => {
    const hub = base();
    expect(leader(tally(hub, "dests"))).toBeNull();
    hub.votes = { a: { name: "A", dests: ["goa"], dates: [], at: 1 }, b: { name: "B", dests: ["coorg"], dates: [], at: 2 } };
    expect(leader(tally(hub, "dests"))).toBeNull();
  });
});

describe("single choice", () => {
  it("keeps one place and one date when the trip is single choice, several otherwise", () => {
    const one = { ...base(), mode: "single" as const };
    expect(cleanVote(one, { voter: "abcdef12", dests: ["goa", "coorg"], dates: ["d1", "d2"] }).vote).toMatchObject({ dests: ["goa"], dates: ["d1"] });
    expect(cleanVote(base(), { voter: "abcdef12", dests: ["goa", "coorg"], dates: ["d1", "d2"] }).vote).toMatchObject({ dests: ["goa", "coorg"], dates: ["d1", "d2"] });
  });
  it("reads the mode when a trip is started", () => {
    expect(parseNew({ title: "t", from: "delhi", dests: ["goa", "coorg"], mode: "single" }).data.mode).toBe("single");
    expect(parseNew({ title: "t", from: "delhi", dests: ["goa", "coorg"], mode: "x" }).data.mode).toBe("multi");
  });
});

describe("locking and progress", () => {
  it("locks only listed options and can unlock", () => {
    let h = applyLock(base(), { dest: "coorg", date: "d2" });
    expect(h.locked).toEqual({ dest: "coorg", date: "d2" });
    h = applyLock(h, { date: null });
    expect(h.locked).toEqual({ dest: "coorg" });
    expect(() => applyLock(base(), { dest: "paris" })).toThrow(HubError);
    expect(() => applyLock(base(), { date: "d7" })).toThrow(HubError);
  });
  it("counts the steps that are done", () => {
    const h = base();
    expect(progress(h)).toMatchObject({ done: 0, of: 4 });
    h.locked = { dest: "goa", date: "d1" }; h.packId = "abc"; h.splitId = "def";
    expect(progress(h)).toMatchObject({ done: 4, of: 4 });
    expect(progress({ ...h, dates: [], locked: { dest: "goa" }, packId: undefined, splitId: undefined })).toMatchObject({ done: 1, of: 3 });
  });
  it("writes an invite", () => expect(inviteText("Goa gang", "https://x/hub/ab12cd34")).toContain("https://x/hub/ab12cd34"));

  it("keeps a friend's own city and budget, and leaves them alone when a later vote does not mention them", () => {
    const hub: HubData = { from: "delhi", dests: ["goa"], dates: [], votes: {}, locked: {} };
    const first = cleanVote(hub, { voter: "abcdef12", dests: ["goa"], from: "mumbai", budget: 12000 }).vote!;
    expect(first).toMatchObject({ from: "mumbai", budget: 12000 });
    expect(cleanVote(hub, { voter: "abcdef12", dests: [] }, first).vote).toMatchObject({ from: "mumbai", budget: 12000 });
    expect(cleanVote(hub, { voter: "abcdef12", dests: ["goa"], from: "" }, first).vote).not.toHaveProperty("from");
    expect(cleanVote(hub, { voter: "abcdef12", dests: ["goa"], from: "mumbai", budget: 5 }).vote).not.toHaveProperty("budget");
    expect(cleanVote(hub, { voter: "abcdef12", from: "mumbai" }).vote).not.toBeNull();
  });
});
