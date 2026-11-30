import { dishType } from "./engine";

/** The three kinds of dish every destination needs, so every meal can offer a veg and a non-veg option and a treat. */
export const DISH_KINDS = [
  { id: "veg", label: "Vegetarian", short: "veg", example: "Himachali dham" },
  { id: "nonveg", label: "Non-vegetarian", short: "non-veg", example: "Goan fish thali" },
  { id: "sweet", label: "Sweet, snack or drink", short: "sweet, snack or drink", example: "Bebinca" },
] as const;
export type DishKind = (typeof DISH_KINDS)[number]["id"];

/** Which kinds a dish counts for. A dish that is both (momos and thukpa) counts as veg and non-veg. */
export function kindsOf(dish: string): DishKind[] {
  const t = dishType(dish);
  return t === "veg" ? ["veg"] : t === "nonveg" ? ["nonveg"] : t === "snack" ? ["sweet"] : ["veg", "nonveg"];
}

/** How many dishes there are of each kind, and which kinds are still missing (at least one of each is needed). */
export function dishCoverage(eat: string[]) {
  const count: Record<DishKind, number> = { veg: 0, nonveg: 0, sweet: 0 };
  for (const d of eat) if (d.trim()) for (const k of kindsOf(d)) count[k]++;
  const missing = DISH_KINDS.filter((k) => count[k.id] === 0).map((k) => k.id);
  return { count, missing, ok: missing.length === 0 };
}

/** Dishes from `candidates` that fill the kinds still missing from `have`, one per missing kind, skipping duplicates. */
export function fillMissingDishes(have: string[], candidates: string[]): string[] {
  const { count } = dishCoverage(have);
  const known = new Set(have.map((d) => d.trim().toLowerCase()));
  const add: string[] = [];
  for (const c of candidates) {
    const name = c.trim();
    if (!name || known.has(name.toLowerCase())) continue;
    const ks = kindsOf(name);
    if (!ks.some((k) => count[k] === 0)) continue;
    add.push(name);
    known.add(name.toLowerCase());
    for (const k of ks) count[k]++;
  }
  return add;
}