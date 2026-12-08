import type { Group } from "./types";

/** What a group has ticked off and added on a shared packing list. Items of the list itself come from the trip. */
export interface PackData { done: string[]; extra: string[]; extraDone: string[] }
export const EMPTY_PACK: PackData = { done: [], extra: [], extraDone: [] };
export const PACK_ID = /^[a-f0-9]{12}$/;
export const MAX_EXTRAS = 40;
const ID = /^[a-z0-9-]{1,24}$/;

export type PackOp =
  | { op: "tick"; id: string; on: boolean }
  | { op: "addExtra"; text: string }
  | { op: "removeExtra"; text: string }
  | { op: "tickExtra"; text: string; on: boolean };

export class PackError extends Error {}

const text = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 60) : "");
const without = (a: string[], x: string) => a.filter((y) => y !== x);
const withOnly = (a: string[], x: string, on: boolean) => (on ? (a.includes(x) ? a : [...a, x]) : without(a, x));

/** Checks one change that arrived from a browser. Throws PackError when it makes no sense. */
export function parseOp(raw: unknown): PackOp {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (b.op === "tick") {
    if (typeof b.id !== "string" || !ID.test(b.id) || typeof b.on !== "boolean") throw new PackError("bad item");
    return { op: "tick", id: b.id, on: b.on };
  }
  const t = text(b.text);
  if (!t) throw new PackError("bad text");
  if (b.op === "addExtra" || b.op === "removeExtra") return { op: b.op, text: t };
  if (b.op === "tickExtra") {
    if (typeof b.on !== "boolean") throw new PackError("bad item");
    return { op: "tickExtra", text: t, on: b.on };
  }
  throw new PackError("unknown change");
}

/**
 * Applies one change to the latest list. Changes are small and apply to whatever is stored now, so two people ticking
 * at the same moment both keep their tick, instead of the last save winning.
 */
export function applyOp(d: PackData, o: PackOp): PackData {
  switch (o.op) {
    case "tick":
      return { ...d, done: withOnly(d.done, o.id, o.on) };
    case "addExtra":
      if (d.extra.includes(o.text)) return d;
      if (d.extra.length >= MAX_EXTRAS) throw new PackError("the list is full");
      return { ...d, extra: [...d.extra, o.text] };
    case "removeExtra":
      return { ...d, extra: without(d.extra, o.text), extraDone: without(d.extraDone, o.text) };
    case "tickExtra":
      return d.extra.includes(o.text) ? { ...d, extraDone: withOnly(d.extraDone, o.text, o.on) } : d;
  }
}

/** The details a new shared list is made from, checked. */
export interface PackMeta { dest: string; from: string; month: number; days: number; group: Group }
export function parseMeta(raw: unknown): PackMeta {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const id = (v: unknown) => (typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : null);
  const dest = id(b.dest), from = id(b.from);
  const month = Number(b.month), days = Number(b.days);
  const group = b.group;
  if (!dest || !from || !Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(days) || days < 1 || days > 60 || !(group === "friends" || group === "couple" || group === "family" || group === "solo")) throw new PackError("bad trip");
  return { dest, from, month, days, group };
}

/** Cleans a list sent from a browser: only known-shaped ids and short texts, no duplicates. */
export function cleanData(raw: unknown): PackData {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown, ok: (s: string) => boolean, max: number) => [...new Set((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && ok(x)))].slice(0, max);
  const extra = list(b.extra, (s) => s.trim() === s && s.length > 0 && s.length <= 60, MAX_EXTRAS);
  return { done: list(b.done, (s) => ID.test(s), 200), extra, extraDone: list(b.extraDone, (s) => extra.includes(s), MAX_EXTRAS) };
}
