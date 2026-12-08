import { describe, expect, it } from "vitest";
import { applyOp, cleanData, EMPTY_PACK, PackError, parseMeta, parseOp } from "@/lib/pack-share";

describe("shared packing list", () => {
  it("ticks and unticks an item without duplicates", () => {
    let d = applyOp(EMPTY_PACK, { op: "tick", id: "passport", on: true });
    d = applyOp(d, { op: "tick", id: "passport", on: true });
    expect(d.done).toEqual(["passport"]);
    expect(applyOp(d, { op: "tick", id: "passport", on: false }).done).toEqual([]);
  });

  it("two people ticking different items both keep their tick", () => {
    const a = applyOp(EMPTY_PACK, { op: "tick", id: "charger", on: true });
    const b = applyOp(a, { op: "tick", id: "meds", on: true });
    expect(b.done.sort()).toEqual(["charger", "meds"]);
  });

  it("adds, ticks and removes an extra", () => {
    let d = applyOp(EMPTY_PACK, { op: "addExtra", text: "Board games" });
    d = applyOp(d, { op: "addExtra", text: "Board games" });
    expect(d.extra).toEqual(["Board games"]);
    d = applyOp(d, { op: "tickExtra", text: "Board games", on: true });
    expect(d.extraDone).toEqual(["Board games"]);
    d = applyOp(d, { op: "removeExtra", text: "Board games" });
    expect(d.extra).toEqual([]);
    expect(d.extraDone).toEqual([]);
  });

  it("ignores ticking an extra that is not on the list and caps the list", () => {
    expect(applyOp(EMPTY_PACK, { op: "tickExtra", text: "Ghost", on: true })).toEqual(EMPTY_PACK);
    const full = { ...EMPTY_PACK, extra: Array.from({ length: 40 }, (_, i) => `item ${i}`) };
    expect(() => applyOp(full, { op: "addExtra", text: "one more" })).toThrow(PackError);
  });

  it("rejects bad changes and bad trips", () => {
    expect(() => parseOp({ op: "tick", id: "Not Valid!", on: true })).toThrow(PackError);
    expect(() => parseOp({ op: "addExtra", text: "   " })).toThrow(PackError);
    expect(() => parseOp({ op: "boom" })).toThrow(PackError);
    expect(parseOp({ op: "addExtra", text: "  Sunscreen  " })).toEqual({ op: "addExtra", text: "Sunscreen" });
    expect(() => parseMeta({ dest: "goa", from: "delhi", month: 13, days: 4, group: "friends" })).toThrow(PackError);
    expect(parseMeta({ dest: "goa", from: "delhi", month: 12, days: 4, group: "friends" })).toEqual({ dest: "goa", from: "delhi", month: 12, days: 4, group: "friends" });
  });

  it("cleans a list sent from a browser", () => {
    const d = cleanData({ done: ["tickets", "tickets", "BAD ID", 5], extra: ["Cards", " padded ", ""], extraDone: ["Cards", "Ghost"] });
    expect(d).toEqual({ done: ["tickets"], extra: ["Cards"], extraDone: ["Cards"] });
  });
});
