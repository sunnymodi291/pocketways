/** Rules and small helpers for comments and reactions on shared trips. No database here, so the page can use them too. */

export const EMOJIS = ["👍", "❤️", "😍", "🔥", "🎒"] as const;
export const MAX_BODY_CHARS = 500;
export const COMMENTS_PER_HOUR = 10;
export const EMAIL_WINDOW = 3600; // seconds: at most one "someone commented" email per trip in this time
export const KINDS = ["comment", "suggestion"] as const;
export type Kind = (typeof KINDS)[number];

export interface SocialComment {
  id: number;
  name: string;
  body: string;
  kind: Kind;
  day: number | null;
  status: "open" | "done";
  created: number;
  /** the viewer wrote it */
  mine: boolean;
}
export interface SocialData {
  comments: SocialComment[];
  reactions: Record<string, number>;
  /** emojis the viewer has picked */
  myReactions: string[];
  signedIn: boolean;
  /** the viewer is the person who shared the trip */
  owner: boolean;
  openSuggestions: number;
}

/** Control characters out, whitespace trimmed (newlines inside a comment are kept). */
export const cleanText = (v: unknown) =>
  [...String(v ?? "")].filter((c) => (c >= " " || c === "\n") && c !== "\u007f").join("").trim();

export type Checked = { ok: true; value: { body: string; kind: Kind; day: number | null } } | { ok: false; error: string };

/** Checks what someone sent. `tripDays` is the length of the plan, so a note cannot point at a day that does not exist. */
export function validateComment(input: unknown, tripDays: number): Checked {
  const d = (input && typeof input === "object" ? input : {}) as { body?: unknown; kind?: unknown; day?: unknown };
  const body = cleanText(d.body);
  if (!body) return { ok: false, error: "write something first" };
  if ([...body].length > MAX_BODY_CHARS) return { ok: false, error: `keep it under ${MAX_BODY_CHARS} characters` };
  const kind = d.kind === undefined ? "comment" : d.kind;
  if (!KINDS.includes(kind as Kind)) return { ok: false, error: "bad kind" };
  let day: number | null = null;
  if (d.day !== undefined && d.day !== null && d.day !== "") {
    day = Number(d.day);
    if (!Number.isInteger(day) || day < 1 || day > tripDays) return { ok: false, error: "that day is not in this trip" };
  }
  return { ok: true, value: { body, kind: kind as Kind, day } };
}

/** `recent` is how many comments this person made in the last hour. */
export const overRateLimit = (recent: number, limit = COMMENTS_PER_HOUR) => recent >= limit;

/**
 * Email the owner only when someone else writes, and only for the first such note in the last hour,
 * so a busy thread does not fill their inbox. `othersRecent` counts earlier notes by people other than the owner.
 */
export const shouldEmailOwner = (authorId: string, ownerId: string, othersRecent: number) => authorId !== ownerId && othersRecent === 0;

/** First name only, so the page shows who wrote a note without exposing a full name. */
export const firstName = (name: string | null | undefined) => (cleanText(name).split(/\s+/)[0] ?? "").slice(0, 24) || "Traveller";

/** Notes about the whole trip first, then Day 1, Day 2 and so on. Order inside a group is kept (oldest first). */
export function groupByDay<T extends { day: number | null }>(items: T[]): { day: number | null; items: T[] }[] {
  const m = new Map<number | null, T[]>();
  for (const it of items) m.set(it.day, [...(m.get(it.day) ?? []), it]);
  return [...m.entries()].sort(([a], [b]) => (a ?? 0) - (b ?? 0)).map(([day, list]) => ({ day, items: list }));
}

/** "just now", "5 min ago", "3 h ago", "2 d ago", then a date. */
export function relativeTime(then: number, now = Math.floor(Date.now() / 1000)) {
  const s = Math.max(0, now - then);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(then * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
