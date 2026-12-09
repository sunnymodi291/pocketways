/**
 * Turns the raw page views and clicks of many visits into plain findings: where people start, where they leave, where
 * they go next, what they click, what they click that does nothing. Pure functions, no database.
 */
export type Ev = { vid: string; at: number; secs: number; k: "v" | "c" | "d"; path: string; label: string | null; device?: string };

export type Item = { k: "v" | "c" | "d"; path: string; label: string | null; secs: number };
export type Session = { id: string; at: number; device: string; items: Item[] };
export type Journey = {
  visits: number;
  pagesPerVisit: number;
  /** percent of visits that looked at one page and clicked nothing */
  bounce: number;
  pages: { path: string; views: number; visits: number; entries: number; exits: number; exitRate: number }[];
  flows: { from: string; to: string; n: number; share: number }[];
  clicks: { label: string; path: string; n: number; visits: number }[];
  dead: { label: string; path: string; n: number }[];
  rage: { label: string; path: string; n: number }[];
  sessions: Session[];
  insights: { tone: "good" | "warn" | "info"; text: string }[];
};

/** Replaces ids in a path so /pack/ab12cd34 and /pack/ff00ee99 count as the same page. */
export function cleanPath(p: string): string {
  const path = (p.split("?")[0].split("#")[0] || "/").slice(0, 80);
  const out = path.split("/").map((seg) => (/^[0-9a-f]{6,}$/i.test(seg) || (seg.length >= 10 && /\d/.test(seg) && /[a-z]/i.test(seg)) ? ":id" : seg)).join("/");
  return out.length > 1 && out.endsWith("/") ? out.slice(0, -1) : out || "/";
}

/** A click label is kept only when it looks like a control's name, never like something a person typed or a personal detail. */
export function cleanLabel(l: unknown): string | null {
  if (typeof l !== "string") return null;
  const s = l.replace(/\s+/g, " ").trim().slice(0, 40);
  if (!s || /@/.test(s) || /\d{4,}/.test(s)) return null;
  return s;
}

const share = (n: number, of: number) => (of > 0 ? (n / of) * 100 : 0);
const pageName = (p: string) => (p === "/" ? "the home page" : p);

export function analyze(events: Ev[]): Journey {
  const byVisit = new Map<string, Ev[]>();
  for (const e of events) (byVisit.get(e.vid) ?? byVisit.set(e.vid, []).get(e.vid)!).push(e);

  const pages = new Map<string, { views: number; visits: Set<string>; entries: number; exits: number }>();
  const flows = new Map<string, number>();
  const clicks = new Map<string, { label: string; path: string; n: number; visits: Set<string> }>();
  const dead = new Map<string, { label: string; path: string; n: number }>();
  const rage = new Map<string, { label: string; path: string; n: number }>();
  const sessions: Session[] = [];
  let totalViews = 0, bounced = 0;
  const pg = (p: string) => pages.get(p) ?? pages.set(p, { views: 0, visits: new Set(), entries: 0, exits: 0 }).get(p)!;

  for (const [id, list] of byVisit) {
    list.sort((a, b) => a.at - b.at || a.secs - b.secs);
    const views = list.filter((e) => e.k === "v");
    totalViews += views.length;
    views.forEach((e, i) => {
      const p = pg(e.path);
      p.views++; p.visits.add(id);
      if (i === 0) p.entries++;
      if (i === views.length - 1) p.exits++;
      if (i > 0 && views[i - 1].path !== e.path) { const key = `${views[i - 1].path}\n${e.path}`; flows.set(key, (flows.get(key) ?? 0) + 1); }
    });
    if (views.length <= 1 && !list.some((e) => e.k === "c")) bounced++;

    // clicks, and rage: three or more clicks on the same thing within three seconds
    let run: Ev[] = [];
    for (const e of list) {
      if (e.k === "v") { run = []; continue; }
      const label = e.label ?? "(unnamed)";
      const key = `${e.path}\n${label}`;
      if (e.k === "c") {
        const c = clicks.get(key) ?? clicks.set(key, { label, path: e.path, n: 0, visits: new Set() }).get(key)!;
        c.n++; c.visits.add(id);
      } else {
        (dead.get(key) ?? dead.set(key, { label, path: e.path, n: 0 }).get(key)!).n++;
      }
      run = run.filter((r) => (r.label ?? "") === (e.label ?? "") && r.path === e.path && e.secs - r.secs <= 3);
      run.push(e);
      if (run.length === 3) (rage.get(key) ?? rage.set(key, { label, path: e.path, n: 0 }).get(key)!).n++;
    }
    sessions.push({ id, at: list[0].at - list[0].secs, device: list[0].device ?? "unknown", items: list.slice(0, 60).map((e) => ({ k: e.k, path: e.path, label: e.label, secs: e.secs })) });
  }

  const visits = byVisit.size;
  const pageList = [...pages.entries()].map(([path, p]) => ({ path, views: p.views, visits: p.visits.size, entries: p.entries, exits: p.exits, exitRate: share(p.exits, p.visits.size) })).sort((a, b) => b.views - a.views).slice(0, 15);
  const flowList = [...flows.entries()].map(([k, n]) => { const [from, to] = k.split("\n"); return { from, to, n, share: 0 }; }).sort((a, b) => b.n - a.n).slice(0, 12);
  const fromTotals = new Map<string, number>();
  for (const [k, n] of flows) { const from = k.split("\n")[0]; fromTotals.set(from, (fromTotals.get(from) ?? 0) + n); }
  flowList.forEach((f) => { f.share = share(f.n, fromTotals.get(f.from) ?? 0); });
  const clickList = [...clicks.values()].map((c) => ({ label: c.label, path: c.path, n: c.n, visits: c.visits.size })).sort((a, b) => b.n - a.n).slice(0, 15);
  const deadList = [...dead.values()].sort((a, b) => b.n - a.n).slice(0, 10);
  const rageList = [...rage.values()].sort((a, b) => b.n - a.n).slice(0, 10);

  const insights: Journey["insights"] = [];
  if (visits >= 3) {
    const entry = [...pageList].sort((a, b) => b.entries - a.entries)[0];
    if (entry?.entries) insights.push({ tone: "info", text: `${Math.round(share(entry.entries, visits))}% of visits start on ${pageName(entry.path)}.` });
    const leave = pageList.filter((p) => p.visits >= 5).sort((a, b) => b.exitRate - a.exitRate)[0];
    if (leave && leave.exitRate >= 30) insights.push({ tone: "warn", text: `${Math.round(leave.exitRate)}% of the visits that reach ${pageName(leave.path)} end there. People leave from this page more than any other.` });
    if (bounced && share(bounced, visits) >= 25) insights.push({ tone: "warn", text: `${Math.round(share(bounced, visits))}% of visits leave without clicking anything or opening another page. The first screen may not give people a reason to stay.` });
    if (clickList[0]) insights.push({ tone: "good", text: `"${clickList[0].label}" is clicked most (${clickList[0].n} times, on ${pageName(clickList[0].path)}).` });
    const topRage = rageList[0];
    if (topRage) insights.push({ tone: "warn", text: `People click "${topRage.label}" again and again on ${pageName(topRage.path)} (${topRage.n} times in a burst). It may look broken or feel slow.` });
    const topDead = deadList[0];
    if (topDead && topDead.n >= 3) insights.push({ tone: "warn", text: `${topDead.n} clicks landed on "${topDead.label}" on ${pageName(topDead.path)}, which does nothing. People expect it to be clickable.` });
  }

  return {
    visits, pagesPerVisit: visits ? totalViews / visits : 0, bounce: share(bounced, visits),
    pages: pageList, flows: flowList, clicks: clickList, dead: deadList, rage: rageList,
    sessions: sessions.sort((a, b) => b.at - a.at).slice(0, 30),
    insights,
  };
}
