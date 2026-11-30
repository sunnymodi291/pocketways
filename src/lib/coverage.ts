const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

/** The places named in a destination name: "Kathmandu & Pokhara" is both Kathmandu and Pokhara. */
const places = (name: string) => name.split(/&|,|\/|\band\b|\bto\b/i).map(norm).filter(Boolean);

/**
 * Whether a suggested place is already covered by a destination we have. Destination names often bundle several
 * places ("Bangkok & Phuket", "Hanoi & Ha Long Bay"), so each part counts, and "Old Manali" is covered by "Manali".
 */
export function isCovered(name: string, existing: { id?: string; name: string }[]): boolean {
  const mine = places(name);
  if (!mine.length) return false;
  const theirs = existing.flatMap((e) => [...places(e.name), ...(e.id ? [norm(e.id)] : [])]);
  return mine.some((m) => theirs.some((t) => t === m || (t.length >= 6 && m.includes(t)) || (m.length >= 6 && t.includes(m))));
}

/** Months (1-12) named in text like "Nov-Feb" or "Apr-Jun, Sep-Oct". A range that runs past December wraps round. */
export function monthsOf(text: string): number[] {
  const M = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const idx = (s: string) => M.indexOf(s.slice(0, 3).toLowerCase());
  const out = new Set<number>();
  const range = /([A-Za-z]{3,9})\s*(?:-|–|—|to)\s*([A-Za-z]{3,9})/g;
  let used = text;
  for (const m of text.matchAll(range)) {
    const a = idx(m[1]), b = idx(m[2]);
    if (a < 0 || b < 0) continue;
    for (let i = a; ; i = (i + 1) % 12) { out.add(i + 1); if (i === b) break; }
    used = used.replace(m[0], " ");
  }
  for (const w of used.match(/[A-Za-z]{3,9}/g) ?? []) { const i = idx(w); if (i >= 0 && w.length <= 9) out.add(i + 1); }
  return [...out].sort((a, b) => a - b);
}
/** A count the way Indian readers expect it: "1.2 lakh", "3.5 crore", "8,500". */
export function lakhs(n: number): string {
  if (n >= 1e7) return `${(n / 1e7).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, "")} crore`;
  if (n >= 1e5) return `${(n / 1e5).toFixed(n >= 1e6 ? 0 : 1).replace(/\.0$/, "")} lakh`;
  return Math.round(n).toLocaleString("en-IN");
}
