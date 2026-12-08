import { z } from "zod";

/**
 * Split costs: the pure logic (no database, no React), so the server, the page and the tests all share it.
 * Money is always whole paise (integers), so nothing is ever rounded by floating point. Wherever an amount is
 * divided, the leftover paise are handed out by a fixed rule, so the parts always add back to the exact total.
 */

export const MAX_MEMBERS = 20;
export const MAX_EXPENSES = 500;
export const MAX_SETTLEMENTS = 500;
export const MAX_PAISE = 100_000_000_000; // 100 crore rupees: far beyond a trip, small enough that sums stay exact
export const CATEGORIES = ["food", "stay", "transport", "activities", "shopping", "other"] as const;
export const MODES = ["equal", "exact", "percent", "shares"] as const;
export type Category = (typeof CATEGORIES)[number];
export type SplitMode = (typeof MODES)[number];
export const SPLIT_ID = /^[a-f0-9]{8}$/;

/**
 * Words that tell what an expense was for, in English and the Hindi words people type. Matched as whole words
 * (a trailing "s" is fine), so "dinner" and "dinners" count but "tea" does not match inside "steak".
 */
const WORDS: Record<Exclude<Category, "other">, string[]> = {
  food: ["breakfast", "brunch", "lunch", "dinner", "supper", "meal", "snack", "snacks", "food", "cafe", "coffee", "tea", "chai", "restaurant", "dhaba", "thali", "biryani", "pizza", "burger", "momo", "maggi", "dosa", "paratha", "sandwich", "dessert", "ice cream", "cake", "bakery", "juice", "drink", "drinks", "beer", "wine", "cocktail", "bar", "pub", "shack", "buffet", "swiggy", "zomato", "khana", "nashta", "bhojan"],
  stay: ["hotel", "hostel", "villa", "resort", "homestay", "home stay", "airbnb", "oyo", "stay", "room", "lodge", "lodging", "guest house", "guesthouse", "dorm", "camp", "campsite", "tent", "accommodation", "check in", "check-in", "booking"],
  transport: ["cab", "taxi", "uber", "ola", "rapido", "auto", "rickshaw", "bus", "train", "flight", "flights", "metro", "ferry", "boat ride", "petrol", "diesel", "fuel", "toll", "parking", "scooter", "bike", "car rental", "rental", "rent a car", "irctc", "redbus", "airport", "transfer", "ride", "driver", "gaadi"],
  activities: ["trek", "trekking", "hike", "hiking", "rafting", "paragliding", "parasailing", "parasail", "scuba", "snorkel", "snorkeling", "diving", "safari", "museum", "fort", "temple", "entry", "ticket", "tickets", "tour", "guide", "jet ski", "water sports", "watersports", "adventure", "spa", "massage", "zipline", "bungee", "cruise", "concert", "show", "movie", "cinema", "club", "party", "ski", "skiing", "surfing", "kayak", "kayaking", "yoga", "boating"],
  shopping: ["shopping", "souvenir", "souvenirs", "gift", "gifts", "clothes", "shirt", "tshirt", "t-shirt", "saree", "sarong", "market", "mall", "handicraft", "jewellery", "jewelry", "bag", "shoes", "sunglasses", "grocery", "groceries", "supermarket", "store", "bought", "magnet"],
};
const ORDER: Exclude<Category, "other">[] = ["transport", "stay", "activities", "food", "shopping"];
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
const MATCH = Object.fromEntries(ORDER.map((c) => [c, new RegExp(`(?<![a-z])(?:${WORDS[c].map(esc).join("|")})s?(?![a-z])`, "gi")])) as Record<Exclude<Category, "other">, RegExp>;

/**
 * The most likely category for what someone typed ("Beach shack dinner" is food, "Scooter rental" is transport), or null
 * when nothing in the text points anywhere. The category with the most matching words wins; on a tie, the one mentioned first.
 */
export function guessCategory(text: string): Category | null {
  const t = String(text ?? "").toLowerCase();
  let best: { c: Category; n: number; at: number } | null = null;
  for (const c of ORDER) {
    const hits = [...t.matchAll(MATCH[c])];
    if (!hits.length) continue;
    const cand = { c, n: hits.length, at: hits[0].index ?? 0 };
    if (!best || cand.n > best.n || (cand.n === best.n && cand.at < best.at)) best = cand;
  }
  return best?.c ?? null;
}

/** A validation or lookup problem, with the HTTP status the API should answer with. */
export class SplitError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const clean = (v: unknown, n: number) =>
  [...String(v ?? "")].filter((c) => c >= " " && c !== "\u007f").join("").trim().slice(0, n);

const hex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
export const newGroupId = () => hex(4);

/* ---------- shapes ---------- */

const memberId = z.string().regex(/^[a-f0-9]{6}$/);
const entryId = z.string().regex(/^[a-f0-9]{8}$/);
const paise = z.number().int().min(1).max(MAX_PAISE);
const name = z.string().transform((s) => clean(s, 24)).pipe(z.string().min(1, "Give each person a name"));
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
const date = z.string().refine(validDate, "Pick a valid date");

/** What a person sends when adding or changing an expense. Checked again by `checkExpense` against the members. */
const expenseBase = z.object({
  title: z.string().transform((s) => clean(s, 60)).pipe(z.string().min(1, "Give the expense a title")),
  amount: paise,
  date,
  category: z.enum(CATEGORIES),
  note: z.string().default("").transform((s) => clean(s, 200)),
  /** who paid, and how much each (one entry for a single payer) */
  paidBy: z.array(z.object({ member: memberId, amount: paise })).min(1).max(MAX_MEMBERS),
  mode: z.enum(MODES),
  /** per person: ignored for "equal"; paise for "exact"; hundredths of a percent for "percent"; share count for "shares" */
  split: z.array(z.object({ member: memberId, value: z.number().int().min(0).max(MAX_PAISE) })).min(1).max(MAX_MEMBERS),
});
export type ExpenseInput = z.infer<typeof expenseBase>;

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const dup = (xs: string[]) => new Set(xs).size !== xs.length;

export const expenseInput = expenseBase.superRefine((e, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: "custom", message });
  if (dup(e.paidBy.map((p) => p.member))) bad("Each payer can only be listed once");
  if (dup(e.split.map((p) => p.member))) bad("Each person can only be listed once");
  if (sum(e.paidBy.map((p) => p.amount)) !== e.amount) bad("The amounts paid must add up to the total");
  const v = e.split.map((s) => s.value);
  if (e.mode === "exact" && sum(v) !== e.amount) bad("The split amounts must add up to the total");
  if (e.mode === "percent" && sum(v) !== 10000) bad("The percentages must add up to 100");
  if (e.mode === "shares" && (v.some((x) => x < 1 || x > 1000) || sum(v) < 1)) bad("Each share must be between 1 and 1000");
});

const stored = expenseBase.extend({ id: entryId, by: z.string().max(24).default(""), created: z.number().int() });
const settlement = z.object({ id: entryId, from: memberId, to: memberId, amount: paise, date, by: z.string().max(24).default(""), created: z.number().int() });
const member = z.object({ id: memberId, name, user: z.string().max(100).optional(), invited: z.string().max(100).optional() });

export interface Member {
  id: string;
  name: string;
  /** the account this person is, once they joined or said so (never sent to other people) */
  user?: string;
  /** an account the creator invited by name from their earlier sheets; it matches them up when they open the link */
  invited?: string;
}
export type Expense = z.infer<typeof stored>;
export type Settlement = z.infer<typeof settlement>;
/** What the database holds in `data`. `rev` goes up by one on every change; it is how two editors are kept from overwriting each other. */
export type GroupData = { rev: number; members: Member[]; expenses: Expense[]; settlements: Settlement[]; /** the trip budget in paise; empty means none set */ budget?: number };
/** What the pages work with: the same, minus account ids. */
export interface GroupBody { /** the trip budget in paise; 0 means none set */ budget?: number; members: { id: string; name: string; /** has an account on the sheet (joined), as opposed to a name someone typed in */ joined?: boolean }[]; expenses: Expense[]; settlements: Settlement[] }

const groupData = z.object({ rev: z.number().int().default(1), members: z.array(member).default([]), expenses: z.array(stored).default([]), settlements: z.array(settlement).default([]), budget: z.number().int().min(0).max(MAX_PAISE).optional() });
export const emptyData = (): GroupData => ({ rev: 1, members: [], expenses: [], settlements: [] });
/** Reads whatever the database holds; anything unreadable becomes an empty sheet rather than an error. */
export const parseData = (raw: unknown): GroupData => {
  const r = groupData.safeParse(raw);
  return r.success ? r.data : emptyData();
};

export const groupTitle = (s: unknown) => clean(s, 60);

/** A new sheet: the creator is the first member, then anyone else named up front (blank and repeated names are dropped). */
export function newData(creator: { id: string; name: string }, others: unknown[] = [], newId: () => string = () => hex(3), invited: { user: string; name: string }[] = []): GroupData {
  const d = emptyData();
  d.members.push({ id: newId(), name: clean(creator.name, 24) || "Me", user: creator.id });
  const taken = (n: string) => d.members.some((m) => m.name.toLowerCase() === n.toLowerCase());
  // people picked from earlier sheets come first: they are real accounts, matched up when they open the link
  for (const p of invited) {
    const n = clean(p.name, 24);
    if (d.members.length >= MAX_MEMBERS) break;
    if (n && !taken(n) && !d.members.some((m) => m.invited === p.user || m.user === p.user)) d.members.push({ id: newId(), name: n, invited: p.user });
  }
  for (const raw of others) {
    const n = clean(raw, 24);
    if (d.members.length >= MAX_MEMBERS) break;
    if (n && !taken(n)) d.members.push({ id: newId(), name: n });
  }
  return d;
}

/* ---------- dividing money ---------- */

/**
 * Splits `total` in proportion to `weights` so the parts add up to exactly `total`.
 * Everyone gets the rounded-down share first; the leftover paise go one each to the largest fractional remainders,
 * and equal remainders go to whoever is listed first, so the same input always gives the same answer.
 */
export function allocate(total: number, weights: number[]): number[] {
  const w = sum(weights);
  if (!weights.length || w <= 0) throw new SplitError(400, "Nobody to split between");
  // whole-number maths only (no float division), so a quotient can never round across a whole number
  const rem = weights.map((x) => (total * x) % w);
  const base = weights.map((x, i) => (total * x - rem[i]) / w);
  let left = total - sum(base);
  const order = weights.map((_, i) => i).sort((a, b) => rem[b] - rem[a] || a - b);
  for (const i of order) {
    if (left <= 0) break;
    if (weights[i] > 0) { base[i] += 1; left -= 1; }
  }
  return base;
}

/** How much each person owes for one expense (people not in the split are left out). */
export function owedBy(e: Pick<Expense, "amount" | "mode" | "split">): Record<string, number> {
  const ids = e.split.map((s) => s.member);
  let parts: number[];
  if (e.mode === "exact") parts = e.split.map((s) => s.value);
  else if (e.mode === "percent") parts = allocate(e.amount, e.split.map((s) => s.value));
  else if (e.mode === "shares") parts = allocate(e.amount, e.split.map((s) => s.value));
  else parts = allocate(e.amount, e.split.map(() => 1));
  return Object.fromEntries(ids.map((id, i) => [id, parts[i]]));
}

/* ---------- balances and settling up ---------- */

export interface Balance {
  id: string;
  /** paid for expenses */
  paid: number;
  /** their share of expenses */
  owed: number;
  /** transfers they made / received through recorded settlements */
  sent: number;
  received: number;
  /** positive: is owed money; negative: owes money */
  net: number;
}

export function balances(g: Pick<GroupBody, "members" | "expenses" | "settlements">): Balance[] {
  const b = new Map<string, Balance>(g.members.map((m) => [m.id, { id: m.id, paid: 0, owed: 0, sent: 0, received: 0, net: 0 }]));
  for (const e of g.expenses) {
    for (const p of e.paidBy) { const r = b.get(p.member); if (r) r.paid += p.amount; }
    for (const [id, v] of Object.entries(owedBy(e))) { const r = b.get(id); if (r) r.owed += v; }
  }
  for (const s of g.settlements) {
    const f = b.get(s.from), t = b.get(s.to);
    if (f) f.sent += s.amount;
    if (t) t.received += s.amount;
  }
  return [...b.values()].map((r) => ({ ...r, net: r.paid - r.owed + r.sent - r.received }));
}

export interface Transfer { from: string; to: string; amount: number }

/**
 * The fewest-transfers plan, the greedy way: the person owed the most is paid by the person who owes the most,
 * until everyone is square. At most (people - 1) transfers, and it always settles every balance exactly.
 */
export function settlePlan(bal: Pick<Balance, "id" | "net">[]): Transfer[] {
  const cr = bal.filter((b) => b.net > 0).map((b) => ({ id: b.id, n: b.net }));
  const db = bal.filter((b) => b.net < 0).map((b) => ({ id: b.id, n: -b.net }));
  const by = (a: { id: string; n: number }, b: { id: string; n: number }) => b.n - a.n || (a.id < b.id ? -1 : 1);
  const out: Transfer[] = [];
  while (cr.length && db.length) {
    cr.sort(by);
    db.sort(by);
    const amount = Math.min(cr[0].n, db[0].n);
    out.push({ from: db[0].id, to: cr[0].id, amount });
    cr[0].n -= amount;
    db[0].n -= amount;
    if (!cr[0].n) cr.shift();
    if (!db[0].n) db.shift();
  }
  return out;
}

/* ---------- summary ---------- */

export function summarize(g: Pick<GroupBody, "members" | "expenses" | "settlements">, me: string | null) {
  const bal = balances(g);
  const cat = new Map<Category, number>();
  for (const e of g.expenses) cat.set(e.category, (cat.get(e.category) ?? 0) + e.amount);
  return {
    total: sum(g.expenses.map((e) => e.amount)),
    byCategory: CATEGORIES.filter((c) => cat.has(c)).map((c) => ({ category: c, amount: cat.get(c)! })).sort((a, b) => b.amount - a.amount),
    perPerson: bal.map((b) => ({ id: b.id, paid: b.paid, spent: b.owed, net: b.net })),
    yourShare: me ? (bal.find((b) => b.id === me)?.owed ?? 0) : null,
  };
}

/* ---------- money text ---------- */

/** 123456 -> "₹1,234.56"; whole rupees drop the ".00". */
export function inr(p: number) {
  const a = Math.abs(p);
  const frac = a % 100;
  return (p < 0 ? "-" : "") + "₹" + Math.floor(a / 100).toLocaleString("en-IN") + (frac ? "." + String(frac).padStart(2, "0") : "");
}

/**
 * Reads what a person typed ("1,250", "₹99.5") into a whole number scaled by 100 (paise, or hundredths of a percent),
 * using string maths only. Anything that isn't a plain number with at most two decimals gives null.
 */
export function parseDecimal(input: string): number | null {
  const m = /^(\d*)(?:\.(\d{1,2}))?$/.exec(input.replace(/[₹,\s%]/g, ""));
  if (!m || (!m[1] && !m[2])) return null;
  return Number(m[1] || "0") * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

/* ---------- changing a sheet ---------- */

const text = (n: number) => z.string().transform((s) => clean(s, n));
export const opSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("addMember"), name }),
  z.object({ op: z.literal("renameMember"), id: memberId, name }),
  z.object({ op: z.literal("removeMember"), id: memberId }),
  /** "this is me": links the person opening the sheet to a member, so "your share" works */
  z.object({ op: z.literal("claimMember"), id: memberId }),
  /** the person opening an invite link joins as themselves (or as the name they were invited under) */
  z.object({ op: z.literal("joinSelf") }),
  z.object({ op: z.literal("addExpense"), expense: expenseInput }),
  z.object({ op: z.literal("updateExpense"), id: entryId, expense: expenseInput }),
  z.object({ op: z.literal("deleteExpense"), id: entryId }),
  z.object({ op: z.literal("addSettlement"), from: memberId, to: memberId, amount: paise, date }),
  z.object({ op: z.literal("deleteSettlement"), id: entryId }),
  /** the trip budget for the whole group; 0 clears it */
  z.object({ op: z.literal("setBudget"), amount: z.number().int().min(0).max(MAX_PAISE) }),
  z.object({ op: z.literal("renameGroup"), title: text(60).pipe(z.string().min(1, "Give the sheet a title")) }),
]);
export type Op = z.infer<typeof opSchema>;

export const parseOp = (raw: unknown): Op => {
  const r = opSchema.safeParse(raw);
  if (!r.success) throw new SplitError(400, r.error.issues[0]?.message || "bad request");
  return r.data;
};

export interface Actor { /** account id */ user: string; /** first name, shown beside what they add */ by: string }

/** Every person named in an expense or a settlement must be on the sheet. */
function checkExpense(e: ExpenseInput, members: Member[]) {
  const ids = new Set(members.map((m) => m.id));
  if ([...e.paidBy.map((p) => p.member), ...e.split.map((s) => s.member)].some((m) => !ids.has(m))) throw new SplitError(400, "That person isn't on this sheet");
}

/**
 * Applies one change to the latest data and returns the new data (the input is not touched). The server runs this on
 * whatever is stored right now, so two people editing at once both keep their changes.
 */
export function applyOp(d: GroupData, op: Op, actor: Actor, newId: () => string = () => hex(4), memberNewId: () => string = () => hex(3)): GroupData {
  const next: GroupData = { ...d, rev: d.rev + 1 };
  const now = Math.floor(Date.now() / 1000);
  const find = <T extends { id: string }>(xs: T[], id: string, what: string) => {
    const x = xs.find((v) => v.id === id);
    if (!x) throw new SplitError(404, `${what} not found`);
    return x;
  };
  switch (op.op) {
    case "addMember":
      if (d.members.length >= MAX_MEMBERS) throw new SplitError(429, `A sheet can have up to ${MAX_MEMBERS} people`);
      if (d.members.some((m) => m.name.toLowerCase() === op.name.toLowerCase())) throw new SplitError(409, "Someone with that name is already here");
      next.members = [...d.members, { id: memberNewId(), name: op.name }];
      break;
    case "renameMember":
      find(d.members, op.id, "Person");
      if (d.members.some((m) => m.id !== op.id && m.name.toLowerCase() === op.name.toLowerCase())) throw new SplitError(409, "Someone with that name is already here");
      next.members = d.members.map((m) => (m.id === op.id ? { ...m, name: op.name } : m));
      break;
    case "removeMember": {
      find(d.members, op.id, "Person");
      const used = d.expenses.some((e) => e.paidBy.some((p) => p.member === op.id) || e.split.some((s) => s.member === op.id)) || d.settlements.some((s) => s.from === op.id || s.to === op.id);
      if (used) throw new SplitError(409, "This person is part of an expense or payment, so they can't be removed");
      next.members = d.members.filter((m) => m.id !== op.id);
      break;
    }
    case "claimMember": {
      const m = find(d.members, op.id, "Person");
      if (m.user && m.user !== actor.user) throw new SplitError(409, "Someone else already claimed this person");
      // one account is one person: claiming a new name lets go of the old one
      next.members = d.members.map((x) => (x.id === op.id ? { id: x.id, name: x.name, user: actor.user } : x.user === actor.user ? { id: x.id, name: x.name } : x));
      break;
    }
    case "joinSelf": {
      if (d.members.some((m) => m.user === actor.user)) return d; // already on the sheet: nothing to do
      const invitedAs = d.members.find((m) => m.invited === actor.user && !m.user);
      if (invitedAs) {
        next.members = d.members.map((m) => (m.id === invitedAs.id ? { id: m.id, name: m.name, user: actor.user } : m));
        break;
      }
      if (d.members.length >= MAX_MEMBERS) throw new SplitError(429, `A sheet can have up to ${MAX_MEMBERS} people`);
      const base = clean(actor.by, 24) || "Me";
      let nm = base;
      for (let n = 2; d.members.some((m) => m.name.toLowerCase() === nm.toLowerCase()); n++) nm = `${base.slice(0, 21)} ${n}`;
      next.members = [...d.members, { id: memberNewId(), name: nm, user: actor.user }];
      break;
    }
    case "addExpense": {
      if (d.expenses.length >= MAX_EXPENSES) throw new SplitError(429, `A sheet can have up to ${MAX_EXPENSES} expenses`);
      checkExpense(op.expense, d.members);
      next.expenses = [...d.expenses, { ...tidy(op.expense), id: newId(), by: actor.by, created: now }];
      break;
    }
    case "updateExpense": {
      const old = find(d.expenses, op.id, "Expense");
      checkExpense(op.expense, d.members);
      next.expenses = d.expenses.map((e) => (e.id === op.id ? { ...tidy(op.expense), id: old.id, by: old.by, created: old.created } : e));
      break;
    }
    case "deleteExpense":
      find(d.expenses, op.id, "Expense");
      next.expenses = d.expenses.filter((e) => e.id !== op.id);
      break;
    case "addSettlement": {
      if (d.settlements.length >= MAX_SETTLEMENTS) throw new SplitError(429, `A sheet can have up to ${MAX_SETTLEMENTS} payments`);
      if (op.from === op.to) throw new SplitError(400, "A person can't pay themselves");
      find(d.members, op.from, "Person");
      find(d.members, op.to, "Person");
      next.settlements = [...d.settlements, { id: newId(), from: op.from, to: op.to, amount: op.amount, date: op.date, by: actor.by, created: now }];
      break;
    }
    case "deleteSettlement":
      find(d.settlements, op.id, "Payment");
      next.settlements = d.settlements.filter((s) => s.id !== op.id);
      break;
    case "setBudget":
      next.budget = op.amount || undefined;
      break;
    case "renameGroup":
      break; // the title lives beside the data, so the server handles it
  }
  return next;
}

/** For an equal split the per-person value means nothing, so it is stored as 1 to keep the data tidy. */
const tidy = (e: ExpenseInput): ExpenseInput => (e.mode === "equal" ? { ...e, split: e.split.map((s) => ({ ...s, value: 1 })) } : e);

/* ---------- sharing ---------- */

/** Plain text for pasting into a chat: who is owed, who owes, and who should pay whom. */
export function settleText(title: string, g: Pick<GroupBody, "members" | "expenses" | "settlements">) {
  const nm = new Map(g.members.map((m) => [m.id, m.name]));
  const bal = balances(g);
  const plan = settlePlan(bal);
  const lines = [`${title}: settle up`, `Total spent: ${inr(sum(g.expenses.map((e) => e.amount)))}`, ""];
  for (const b of bal) lines.push(`${nm.get(b.id)}: ${b.net > 0 ? "gets back " + inr(b.net) : b.net < 0 ? "owes " + inr(-b.net) : "all square"}`);
  lines.push("");
  if (!plan.length) lines.push("Everyone is settled up.");
  else {
    lines.push("To settle up:");
    for (const t of plan) lines.push(`${nm.get(t.from)} pays ${nm.get(t.to)} ${inr(t.amount)}`);
  }
  return lines.join("\n");
}
