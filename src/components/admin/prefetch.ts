/**
 * Once a page has loaded, quietly fetch the other choices of its filters, one at a time, so switching to them shows at once.
 * Answers go into the page's own cache. Returns a function that stops the rest (when the page changes).
 */
export function warm(jobs: { key: string; url: string }[], cache: Map<string, unknown>): () => void {
  let stop = false;
  const t = setTimeout(async () => {
    for (const j of jobs) {
      if (stop) return;
      if (cache.has(j.key)) continue;
      try { const r = await fetch(j.url); if (r.ok) cache.set(j.key, await r.json()); } catch { /* the filter will just load when picked */ }
    }
  }, 800);
  return () => { stop = true; clearTimeout(t); };
}
