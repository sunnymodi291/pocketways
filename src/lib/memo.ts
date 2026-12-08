/**
 * Remembers an answer for a few seconds, per server instance. Meant for admin numbers that are slow to work out and
 * fine to be a little behind (counts, charts). Two calls that arrive together share one run instead of each hitting the
 * database. A failure is never remembered, so the next call simply tries again.
 */
const g = globalThis as unknown as { __twmemo?: Map<string, { at: number; v?: unknown; p?: Promise<unknown> }> };

export async function memo<T>(key: string, ttlMs: number, run: () => Promise<T>): Promise<T> {
  const store = (g.__twmemo ??= new Map());
  const hit = store.get(key);
  if (hit) {
    if (hit.p) return hit.p as Promise<T>; // already being worked out: wait for it
    if (Date.now() - hit.at < ttlMs) return hit.v as T;
  }
  const p = run().then(
    (v) => { store.set(key, { at: Date.now(), v }); return v; },
    (e) => { store.delete(key); throw e; },
  );
  store.set(key, { at: hit?.at ?? 0, v: hit?.v, p });
  return p;
}

/** Forget remembered answers whose key starts with this (after a change that should show at once). */
export function forget(prefix: string) {
  for (const k of g.__twmemo?.keys() ?? []) if (k.startsWith(prefix)) g.__twmemo!.delete(k);
}
