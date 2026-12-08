import { describe, expect, it } from "vitest";
import {
  MAX_EXPENSES,
  MAX_MEMBERS,
  SplitError,
  allocate,
  applyOp,
  balances,
  expenseInput,
  guessCategory,
  inr,
  newData,
  owedBy,
  parseData,
  parseDecimal,
  parseOp,
  settlePlan,
  settleText,
  summarize,
  type Expense,
  type ExpenseInput,
  type GroupData,
} from "@/lib/split";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const ids = (n: number) => Array.from({ length: n }, (_, i) => `a0000${i.toString(16).padStart(1, "0")}`.slice(0, 6));

/** a sheet with fixed ids so expectations are readable */
let counter = 0;
const nid = () => (++counter).toString(16).padStart(8, "0");
const mid = () => (++counter).toString(16).padStart(6, "0");
const actor = { user: "u1", by: "Asha" };

function sheet(names = ["Asha", "Ravi", "Meera"]) {
  let d = newData({ id: "u1", name: names[0] }, names.slice(1), mid);
  return d;
}

const exp = (d: GroupData, over: Partial<ExpenseInput> & { amount: number }): ExpenseInput => {
  const everyone = d.members.map((m) => m.id);
  return { title: "Dinner", date: "2026-11-20", category: "food", note: "", paidBy: [{ member: everyone[0], amount: over.amount }], mode: "equal", split: everyone.map((member) => ({ member, value: 1 })), ...over };
};
const add = (d: GroupData, e: ExpenseInput) => applyOp(d, { op: "addExpense", expense: expenseInput.parse(e) }, actor, nid, mid);
const asExpense = (e: ExpenseInput): Expense => ({ ...e, id: "00000001", by: "", created: 0 });

describe("allocate: exact rounding", () => {
  it("always adds back to the total", () => {
    for (const total of [1, 2, 3, 99, 100, 101, 1000, 33333, 100000001]) {
      for (const w of [[1], [1, 1], [1, 1, 1], [2, 1, 1], [3, 3, 7], [1, 2, 3, 4, 5, 6, 7], [5000, 3333, 1667]]) {
        const parts = allocate(total, w);
        expect(sum(parts)).toBe(total);
        expect(parts.every((p) => Number.isInteger(p) && p >= 0)).toBe(true);
      }
    }
  });
  it("hands leftover paise to the first people on ties, deterministically", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(100, [1, 1, 1])).toEqual(allocate(100, [1, 1, 1]));
    expect(allocate(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });
  it("gives the extra paise to the biggest remainder first", () => {
    // 10 split 2:1:1 -> 5, 2.5, 2.5 -> the two halves share the leftover in order
    expect(allocate(10, [2, 1, 1])).toEqual([5, 3, 2]);
    expect(allocate(7, [1, 6])).toEqual([1, 6]);
    expect(allocate(5, [1, 4, 0])).toEqual([1, 4, 0]);
  });
  it("never gives paise to someone with a zero weight", () => {
    expect(allocate(1, [0, 1])).toEqual([0, 1]);
    expect(allocate(3, [0, 1, 1, 0])).toEqual([0, 2, 1, 0]);
  });
  it("stays exact for very large amounts", () => {
    const total = 99_999_999_999;
    expect(sum(allocate(total, [3, 3, 7, 1000]))).toBe(total);
    expect(sum(allocate(total, Array(20).fill(1000)))).toBe(total);
  });
  it("refuses an empty or all-zero split", () => {
    expect(() => allocate(100, [])).toThrow(SplitError);
    expect(() => allocate(100, [0, 0])).toThrow(SplitError);
  });
});

describe("the four split modes", () => {
  const [a, b, c] = ids(3);
  const base = { amount: 10000, paidBy: [{ member: a, amount: 10000 }] };

  it("equal: shares add up to the total", () => {
    const o = owedBy({ ...base, mode: "equal", split: [a, b, c].map((member) => ({ member, value: 1 })) });
    expect(o).toEqual({ [a]: 3334, [b]: 3333, [c]: 3333 });
    expect(sum(Object.values(o))).toBe(10000);
  });
  it("equal: only the chosen people owe", () => {
    expect(owedBy({ ...base, mode: "equal", split: [b, c].map((member) => ({ member, value: 1 })) })).toEqual({ [b]: 5000, [c]: 5000 });
  });
  it("exact: uses the typed amounts", () => {
    expect(owedBy({ ...base, mode: "exact", split: [{ member: a, value: 2500 }, { member: b, value: 7500 }] })).toEqual({ [a]: 2500, [b]: 7500 });
  });
  it("percent: hundredths of a percent, exact total even when it doesn't divide", () => {
    const o = owedBy({ amount: 10001, mode: "percent", split: [{ member: a, value: 3333 }, { member: b, value: 3333 }, { member: c, value: 3334 }] });
    expect(sum(Object.values(o))).toBe(10001);
    expect(o[c]).toBeGreaterThanOrEqual(o[a]);
  });
  it("shares: 2:1:1", () => {
    expect(owedBy({ ...base, mode: "shares", split: [{ member: a, value: 2 }, { member: b, value: 1 }, { member: c, value: 1 }] })).toEqual({ [a]: 5000, [b]: 2500, [c]: 2500 });
  });
  it("shares: leftover paise still add up", () => {
    const o = owedBy({ amount: 10001, mode: "shares", split: [{ member: a, value: 2 }, { member: b, value: 1 }, { member: c, value: 1 }] });
    expect(sum(Object.values(o))).toBe(10001);
  });
});

describe("expense validation", () => {
  const d = sheet();
  const base = exp(d, { amount: 10000 });
  const bad = (e: unknown) => expect(expenseInput.safeParse(e).success).toBe(false);

  it("accepts a normal expense and trims the title", () => {
    const r = expenseInput.parse({ ...base, title: "  Dinner  " });
    expect(r.title).toBe("Dinner");
    expect(r.note).toBe("");
  });
  it("rejects fractional, zero, negative and oversized amounts", () => {
    bad({ ...base, amount: 100.5 });
    bad({ ...base, amount: 0 });
    bad({ ...base, amount: -5 });
    bad({ ...base, amount: 1e12 });
  });
  it("rejects a blank title, a bad date and an unknown category", () => {
    bad({ ...base, title: "   " });
    bad({ ...base, date: "2026-02-30" });
    bad({ ...base, date: "yesterday" });
    bad({ ...base, category: "drinks" });
  });
  it("payer amounts must add up to the total", () => {
    const [a, b] = d.members.map((m) => m.id);
    bad({ ...base, paidBy: [{ member: a, amount: 4000 }, { member: b, amount: 5000 }] });
    expect(expenseInput.safeParse({ ...base, paidBy: [{ member: a, amount: 4000 }, { member: b, amount: 6000 }] }).success).toBe(true);
    bad({ ...base, paidBy: [{ member: a, amount: 5000 }, { member: a, amount: 5000 }] });
  });
  it("exact amounts, percentages and shares are checked", () => {
    const [a, b] = d.members.map((m) => m.id);
    bad({ ...base, mode: "exact", split: [{ member: a, value: 4000 }, { member: b, value: 5000 }] });
    bad({ ...base, mode: "percent", split: [{ member: a, value: 5000 }, { member: b, value: 4000 }] });
    bad({ ...base, mode: "shares", split: [{ member: a, value: 0 }, { member: b, value: 1 }] });
    expect(expenseInput.safeParse({ ...base, mode: "percent", split: [{ member: a, value: 5000 }, { member: b, value: 5000 }] }).success).toBe(true);
  });
  it("needs someone in the split, once each", () => {
    const a = d.members[0].id;
    bad({ ...base, split: [] });
    bad({ ...base, split: [{ member: a, value: 1 }, { member: a, value: 1 }] });
  });
  it("applyOp refuses people who are not on the sheet", () => {
    const e = expenseInput.parse({ ...base, paidBy: [{ member: "ffffff", amount: 10000 }] });
    expect(() => applyOp(d, { op: "addExpense", expense: e }, actor)).toThrow(/isn't on this sheet/);
  });
});

describe("balances", () => {
  it("a simple equal dinner: payer is owed the others' shares, and nets sum to zero", () => {
    let d = sheet();
    d = add(d, exp(d, { amount: 30000 }));
    const bal = balances(d);
    const [a, b, c] = d.members.map((m) => m.id);
    expect(bal.find((x) => x.id === a)).toMatchObject({ paid: 30000, owed: 10000, net: 20000 });
    expect(bal.find((x) => x.id === b)).toMatchObject({ paid: 0, owed: 10000, net: -10000 });
    expect(bal.find((x) => x.id === c)?.net).toBe(-10000);
    expect(sum(bal.map((x) => x.net))).toBe(0);
  });
  it("multi-payer expenses credit each payer", () => {
    let d = sheet();
    const [a, b, c] = d.members.map((m) => m.id);
    d = add(d, exp(d, { amount: 9000, paidBy: [{ member: a, amount: 6000 }, { member: b, amount: 3000 }] }));
    const bal = Object.fromEntries(balances(d).map((x) => [x.id, x]));
    expect(bal[a].net).toBe(3000);
    expect(bal[b].net).toBe(0);
    expect(bal[c].net).toBe(-3000);
  });
  it("nets always sum to zero with awkward amounts and modes", () => {
    let d = sheet(["A", "B", "C", "D", "E"]);
    const m = d.members.map((x) => x.id);
    d = add(d, exp(d, { amount: 10001, paidBy: [{ member: m[0], amount: 5001 }, { member: m[3], amount: 5000 }] }));
    d = add(d, exp(d, { amount: 7777, mode: "shares", split: m.map((member, i) => ({ member, value: i + 1 })), paidBy: [{ member: m[2], amount: 7777 }] }));
    d = add(d, exp(d, { amount: 1, split: [{ member: m[4], value: 1 }, { member: m[1], value: 1 }], paidBy: [{ member: m[1], amount: 1 }] }));
    d = add(d, exp(d, { amount: 12345, mode: "percent", split: [{ member: m[0], value: 3333 }, { member: m[1], value: 3333 }, { member: m[4], value: 3334 }], paidBy: [{ member: m[4], amount: 12345 }] }));
    const bal = balances(d);
    expect(sum(bal.map((x) => x.net))).toBe(0);
    expect(sum(bal.map((x) => x.paid))).toBe(sum(bal.map((x) => x.owed)));
  });
  it("recorded settlements reduce what is owed", () => {
    let d = sheet();
    const [a, b, c] = d.members.map((m) => m.id);
    d = add(d, exp(d, { amount: 30000 }));
    d = applyOp(d, { op: "addSettlement", from: b, to: a, amount: 10000, date: "2026-11-21" }, actor, nid, mid);
    const bal = Object.fromEntries(balances(d).map((x) => [x.id, x]));
    expect(bal[b]).toMatchObject({ sent: 10000, net: 0 });
    expect(bal[a]).toMatchObject({ received: 10000, net: 10000 });
    expect(bal[c].net).toBe(-10000);
    expect(sum(Object.values(bal).map((x) => x.net))).toBe(0);
    // a partial payment leaves the rest
    d = applyOp(d, { op: "addSettlement", from: c, to: a, amount: 4000, date: "2026-11-21" }, actor, nid, mid);
    expect(balances(d).find((x) => x.id === c)?.net).toBe(-6000);
  });
  it("paying back everything settles to nothing", () => {
    let d = sheet();
    const [a, b, c] = d.members.map((m) => m.id);
    d = add(d, exp(d, { amount: 30000 }));
    for (const from of [b, c]) d = applyOp(d, { op: "addSettlement", from, to: a, amount: 10000, date: "2026-11-21" }, actor, nid, mid);
    expect(balances(d).every((x) => x.net === 0)).toBe(true);
    expect(settlePlan(balances(d))).toEqual([]);
  });
});

describe("settle up plan", () => {
  const apply = (nets: Record<string, number>) => {
    const bal = Object.entries(nets).map(([id, net]) => ({ id, net }));
    const plan = settlePlan(bal);
    const after = Object.fromEntries(bal.map((b) => [b.id, b.net]));
    for (const t of plan) { after[t.from] += t.amount; after[t.to] -= t.amount; }
    return { plan, after };
  };

  it("settles everyone to zero", () => {
    const { plan, after } = apply({ a: 5000, b: -2000, c: -3000 });
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
    expect(plan.length).toBe(2);
  });
  it("uses at most (people - 1) transfers and every amount is positive", () => {
    const nets = { a: 1000, b: 2500, c: -3000, d: -500, e: 700, f: -700 };
    const { plan, after } = apply(nets);
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
    expect(plan.length).toBeLessThanOrEqual(Object.keys(nets).length - 1);
    expect(plan.every((t) => t.amount > 0 && t.from !== t.to)).toBe(true);
  });
  it("is one transfer when two people just owe each other", () => {
    expect(settlePlan([{ id: "a", net: 4200 }, { id: "b", net: -4200 }])).toEqual([{ from: "b", to: "a", amount: 4200 }]);
  });
  it("needs nothing when everyone is square, and the plan is deterministic", () => {
    expect(settlePlan([{ id: "a", net: 0 }, { id: "b", net: 0 }])).toEqual([]);
    const bal = [{ id: "a", net: 100 }, { id: "b", net: 100 }, { id: "c", net: -100 }, { id: "d", net: -100 }];
    expect(settlePlan(bal)).toEqual(settlePlan([...bal].reverse()));
  });
  it("works on a real sheet", () => {
    let d = sheet(["A", "B", "C", "D"]);
    const m = d.members.map((x) => x.id);
    d = add(d, exp(d, { amount: 40001, paidBy: [{ member: m[0], amount: 40001 }] }));
    d = add(d, exp(d, { amount: 15000, paidBy: [{ member: m[1], amount: 15000 }], mode: "shares", split: m.map((member, i) => ({ member, value: i + 1 })) }));
    const plan = settlePlan(balances(d));
    // after doing the plan, record it as payments: everybody is square
    for (const t of plan) d = applyOp(d, { op: "addSettlement", ...t, date: "2026-11-22" }, actor, nid, mid);
    expect(balances(d).every((x) => x.net === 0)).toBe(true);
    expect(plan.length).toBeLessThanOrEqual(3);
  });
});

describe("summary", () => {
  it("totals, categories, per-person spend and your share", () => {
    let d = sheet();
    const [a, b] = d.members.map((m) => m.id);
    d = add(d, exp(d, { amount: 30000, category: "food" }));
    d = add(d, exp(d, { amount: 60000, category: "stay", paidBy: [{ member: b, amount: 60000 }] }));
    d = add(d, exp(d, { amount: 10000, category: "food" }));
    const s = summarize(d, a);
    expect(s.total).toBe(100000);
    expect(s.byCategory).toEqual([{ category: "stay", amount: 60000 }, { category: "food", amount: 40000 }]);
    expect(sum(s.perPerson.map((p) => p.spent))).toBe(100000);
    expect(s.yourShare).toBe(s.perPerson.find((p) => p.id === a)?.spent);
    expect(summarize(d, null).yourShare).toBeNull();
  });
  it("settlements are not spending", () => {
    let d = sheet();
    const [a, b] = d.members.map((m) => m.id);
    d = add(d, exp(d, { amount: 30000 }));
    d = applyOp(d, { op: "addSettlement", from: b, to: a, amount: 10000, date: "2026-11-21" }, actor, nid, mid);
    expect(summarize(d, a).total).toBe(30000);
  });
});

describe("money text", () => {
  it("formats paise as rupees", () => {
    expect(inr(0)).toBe("₹0");
    expect(inr(5)).toBe("₹0.05");
    expect(inr(123456)).toBe("₹1,234.56");
    expect(inr(10000000)).toBe("₹1,00,000");
    expect(inr(-2550)).toBe("-₹25.50");
  });
  it("parses typed money without floats", () => {
    expect(parseDecimal("1,250")).toBe(125000);
    expect(parseDecimal("₹99.5")).toBe(9950);
    expect(parseDecimal("0.07")).toBe(7);
    expect(parseDecimal(".5")).toBe(50);
    expect(parseDecimal("19.99")).toBe(1999);
    expect(parseDecimal("33.33%")).toBe(3333);
  });
  it("rejects anything else", () => {
    for (const s of ["", "abc", "1.234", "-5", "1e3", "1.2.3", "."]) expect(parseDecimal(s)).toBeNull();
  });
});

describe("changing a sheet", () => {
  it("starts with the creator linked and named others, dropping blanks and repeats", () => {
    const d = newData({ id: "u1", name: "Asha" }, ["Ravi", " ", "ravi", "Meera", 7], mid);
    expect(d.members.map((m) => m.name)).toEqual(["Asha", "Ravi", "Meera", "7"]);
    expect(d.members[0].user).toBe("u1");
    expect(d.rev).toBe(1);
  });
  it("every change bumps rev and leaves the input alone", () => {
    const d = sheet();
    const next = applyOp(d, { op: "addMember", name: "Zed" }, actor, nid, mid);
    expect(next.rev).toBe(d.rev + 1);
    expect(d.members.length).toBe(3);
    expect(next.members.length).toBe(4);
  });
  it("adds, edits and deletes an expense, remembering who added it", () => {
    let d = sheet();
    d = add(d, exp(d, { amount: 9000 }));
    const e = d.expenses[0];
    expect(e.by).toBe("Asha");
    d = applyOp(d, { op: "updateExpense", id: e.id, expense: expenseInput.parse(exp(d, { amount: 12000, title: "Lunch" })) }, { user: "u2", by: "Ravi" }, nid, mid);
    expect(d.expenses[0]).toMatchObject({ id: e.id, title: "Lunch", amount: 12000, by: "Asha", created: e.created });
    d = applyOp(d, { op: "deleteExpense", id: e.id }, actor, nid, mid);
    expect(d.expenses).toEqual([]);
    expect(() => applyOp(d, { op: "deleteExpense", id: e.id }, actor)).toThrow(/not found/);
  });
  it("an equal split is stored tidily", () => {
    let d = sheet();
    d = add(d, exp(d, { amount: 9000, split: d.members.map((m) => ({ member: m.id, value: 77 })) }));
    expect(d.expenses[0].split.every((s) => s.value === 1)).toBe(true);
  });
  it("members: no duplicate names, rename, and removal only when unused", () => {
    let d = sheet();
    expect(() => applyOp(d, { op: "addMember", name: "RAVI" }, actor)).toThrow(/already here/);
    const [a, b] = d.members.map((m) => m.id);
    d = applyOp(d, { op: "renameMember", id: b, name: "Ravindra" }, actor);
    expect(d.members[1].name).toBe("Ravindra");
    expect(() => applyOp(d, { op: "renameMember", id: b, name: "asha" }, actor)).toThrow(/already here/);
    d = add(d, exp(d, { amount: 9000 }));
    expect(() => applyOp(d, { op: "removeMember", id: b }, actor)).toThrow(/can't be removed/);
    d = applyOp(d, { op: "addMember", name: "Newbie" }, actor, nid, mid);
    const n = d.members[3].id;
    d = applyOp(d, { op: "removeMember", id: n }, actor);
    expect(d.members.some((m) => m.id === n)).toBe(false);
    expect(a).toBeTruthy();
  });
  it("claiming a member links the account, one account to one person", () => {
    let d = sheet();
    const [a, b, c] = d.members.map((m) => m.id);
    const ravi = { user: "u2", by: "Ravi" };
    d = applyOp(d, { op: "claimMember", id: b }, ravi);
    expect(d.members[1].user).toBe("u2");
    expect(() => applyOp(d, { op: "claimMember", id: b }, { user: "u3", by: "X" })).toThrow(/already claimed/);
    d = applyOp(d, { op: "claimMember", id: c }, ravi); // moves from Ravi to Meera
    expect(d.members.filter((m) => m.user === "u2").map((m) => m.id)).toEqual([c]);
    expect(d.members[0].user).toBe("u1");
    expect(a).toBeTruthy();
  });
  it("settlements: not to yourself, only between members, can be undone", () => {
    let d = sheet();
    const [a, b] = d.members.map((m) => m.id);
    expect(() => applyOp(d, { op: "addSettlement", from: a, to: a, amount: 100, date: "2026-11-21" }, actor)).toThrow(/themselves/);
    expect(() => applyOp(d, { op: "addSettlement", from: a, to: "ffffff", amount: 100, date: "2026-11-21" }, actor)).toThrow(/not found/);
    d = applyOp(d, { op: "addSettlement", from: a, to: b, amount: 100, date: "2026-11-21" }, actor, nid, mid);
    expect(d.settlements).toHaveLength(1);
    d = applyOp(d, { op: "deleteSettlement", id: d.settlements[0].id }, actor);
    expect(d.settlements).toHaveLength(0);
  });
  it("budget: set, change and clear it; bad amounts are refused", () => {
    let d = sheet();
    expect(d.budget).toBeUndefined();
    d = applyOp(d, parseOp({ op: "setBudget", amount: 2500000 }), actor);
    expect(d.budget).toBe(2500000);
    expect(parseData(JSON.parse(JSON.stringify(d))).budget).toBe(2500000); // survives being stored
    d = applyOp(d, parseOp({ op: "setBudget", amount: 0 }), actor);
    expect(d.budget).toBeUndefined();
    expect(() => parseOp({ op: "setBudget", amount: -1 })).toThrow();
    expect(() => parseOp({ op: "setBudget", amount: 1.5 })).toThrow();
  });
  it("caps people and expenses", () => {
    let d = sheet(["P0"]);
    for (let i = 1; i < MAX_MEMBERS; i++) d = applyOp(d, { op: "addMember", name: `P${i}` }, actor, nid, mid);
    expect(d.members).toHaveLength(MAX_MEMBERS);
    expect(() => applyOp(d, { op: "addMember", name: "One more" }, actor)).toThrow(/up to 20/);
    const e = exp(d, { amount: 100 });
    const full: GroupData = { ...d, expenses: Array.from({ length: MAX_EXPENSES }, (_, i) => asExpense({ ...e, title: String(i) })) };
    expect(() => applyOp(full, { op: "addExpense", expense: expenseInput.parse(e) }, actor)).toThrow(/up to 500/);
  });
  it("two people editing the same starting point both keep their changes when applied in turn", () => {
    const start = sheet();
    const mine = applyOp(start, { op: "addMember", name: "X" }, actor, nid, mid);
    // the second change is applied to the latest data, not to the stale copy
    const both = add(mine, exp(mine, { amount: 5000 }));
    expect(both.members).toHaveLength(4);
    expect(both.expenses).toHaveLength(1);
    expect(both.rev).toBe(start.rev + 2);
  });
});

describe("parsing what the server receives", () => {
  it("parseOp rejects unknown or malformed operations with a 400", () => {
    for (const bad of [{ op: "nope" }, {}, { op: "addMember" }, { op: "addMember", name: "  " }, { op: "deleteExpense", id: "zz" }, { op: "addSettlement", from: "a", to: "b" }]) {
      try { parseOp(bad); expect.unreachable(); } catch (e) { expect((e as SplitError).status).toBe(400); }
    }
  });
  it("parseOp cleans names", () => {
    expect(parseOp({ op: "addMember", name: "  Asha\u0000 Rao  " })).toEqual({ op: "addMember", name: "Asha Rao" });
    expect(parseOp({ op: "addMember", name: "x".repeat(80) })).toMatchObject({ name: "x".repeat(24) });
  });
  it("parseData turns anything unreadable into an empty sheet", () => {
    expect(parseData(null).members).toEqual([]);
    expect(parseData({}).rev).toBe(1);
    expect(parseData({ members: "oops" }).expenses).toEqual([]);
  });
});

describe("settle-up text", () => {
  it("lists balances and who pays whom", () => {
    let d = newData({ id: "u1", name: "Asha" }, ["Ravi", "Meera"], mid);
    d = add(d, exp(d, { amount: 30000 }));
    const t = settleText("Goa trip", d);
    expect(t).toContain("Goa trip: settle up");
    expect(t).toContain("Total spent: ₹300");
    expect(t).toContain("Asha: gets back ₹200");
    expect(t).toContain("Ravi: owes ₹100");
    expect(t).toContain("Ravi pays Asha ₹100");
    expect(t).toContain("Meera pays Asha ₹100");
  });
  it("says so when everyone is square", () => {
    const d = newData({ id: "u1", name: "Asha" }, ["Ravi"], mid);
    expect(settleText("Trip", d)).toContain("Everyone is settled up.");
  });
});

describe("joining a sheet from an invite link", () => {
  it("a new person joins as themselves and shows as joined", () => {
    let d = sheet(["Asha", "Ravi"]);
    d = applyOp(d, { op: "joinSelf" }, { user: "u9", by: "Kabir" }, nid, mid);
    const k = d.members.find((m) => m.user === "u9");
    expect(k?.name).toBe("Kabir");
    expect(d.members).toHaveLength(3);
  });
  it("joining twice changes nothing", () => {
    let d = sheet(["Asha", "Ravi"]);
    d = applyOp(d, { op: "joinSelf" }, { user: "u9", by: "Kabir" }, nid, mid);
    const again = applyOp(d, { op: "joinSelf" }, { user: "u9", by: "Kabir" }, nid, mid);
    expect(again.members).toHaveLength(3);
    expect(again.rev).toBe(d.rev);
  });
  it("a name that is already taken gets a number", () => {
    let d = sheet(["Asha", "Ravi"]);
    d = applyOp(d, { op: "joinSelf" }, { user: "u9", by: "Ravi" }, nid, mid);
    expect(d.members.map((m) => m.name)).toEqual(["Asha", "Ravi", "Ravi 2"]);
  });
  it("respects the people limit", () => {
    const names = Array.from({ length: MAX_MEMBERS }, (_, i) => `P${i}`);
    expect(() => applyOp(sheet(names), { op: "joinSelf" }, { user: "u9", by: "Kabir" }, nid, mid)).toThrow(SplitError);
  });
});

describe("people picked from earlier sheets", () => {
  it("are added as invited members, before the typed names, without repeats", () => {
    const d = newData({ id: "u1", name: "Asha" }, ["Meera", "ravi"], mid, [{ user: "u2", name: "Ravi" }, { user: "u2", name: "Ravi again" }]);
    expect(d.members.map((m) => m.name)).toEqual(["Asha", "Ravi", "Meera"]); // typed "ravi" is a duplicate name, the second u2 is the same account
    expect(d.members[1].invited).toBe("u2");
    expect(d.members[1].user).toBeUndefined();
  });
  it("the invited person joining takes that name, not a new one", () => {
    let d = newData({ id: "u1", name: "Asha" }, [], mid, [{ user: "u2", name: "Ravi" }]);
    d = applyOp(d, { op: "joinSelf" }, { user: "u2", by: "Ravindra" }, nid, mid);
    expect(d.members).toHaveLength(2);
    expect(d.members[1]).toMatchObject({ name: "Ravi", user: "u2" });
    expect(d.members[1].invited).toBeUndefined();
  });
  it("never go past the people limit", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ user: `x${i}`, name: `N${i}` }));
    expect(newData({ id: "u1", name: "Asha" }, ["Late"], mid, many).members).toHaveLength(MAX_MEMBERS);
  });
});

describe("guessing the category from the title", () => {
  it.each([
    ["Dinner at the beach shack", "food"],
    ["Breakfast at Infantaria", "food"],
    ["chai and maggi", "food"],
    ["Villa for 3 nights", "stay"],
    ["Hostel booking", "stay"],
    ["Scooter rentals", "transport"],
    ["Uber to airport", "transport"],
    ["Train tickets Mumbai to Goa", "transport"],
    ["Petrol and toll", "transport"],
    ["Water sports", "activities"],
    ["Fort entry tickets", "activities"],
    ["Souvenirs and sarongs", "shopping"],
    ["Gifts for family", "shopping"],
  ] as const)("%s is %s", (text, want) => {
    expect(guessCategory(text)).toBe(want);
  });
  it("gives nothing when the text points nowhere", () => {
    expect(guessCategory("")).toBeNull();
    expect(guessCategory("Misc")).toBeNull();
    expect(guessCategory("Ravi owes")).toBeNull();
  });
  it("matches whole words only", () => {
    expect(guessCategory("steak")).toBeNull(); // "tea" inside a word is not tea
    expect(guessCategory("barcelona")).toBeNull(); // "bar" inside a word
  });
  it("the category with the most matching words wins, then the one mentioned first", () => {
    expect(guessCategory("Hotel dinner lunch")).toBe("food");
    expect(guessCategory("Hotel breakfast")).toBe("stay");
  });
});
