import type { Result } from "./engine";

/** Budgets people can pick for "Surprise me", per person in rupees. */
export const SURPRISE_BUDGETS = [5000, 8000, 12000, 15000, 25000, 40000] as const;
export const SURPRISE_DAYS = { min: 2, max: 10 } as const;

/**
 * Three different trips to surprise someone with: drawn at random from the best matches that fit the filters,
 * so pressing Shuffle gives a new set, and shown best match first. `rand` is injectable so tests are predictable.
 */
export function pickSurprises(results: Result[], n = 3, rand: () => number = Math.random): Result[] {
  const pool = results.slice(0, Math.max(n, Math.min(12, results.length))); // results come best match first
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n).sort((a, b) => b.score - a.score);
}
