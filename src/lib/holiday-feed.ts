import type { Holiday } from "./holidays";

/** Google's public "Holidays in India" calendar. No key needed; it covers about a decade ahead. */
const FEED = "https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics";

const unescapeIcs = (s: string) => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

/**
 * Reads the public holidays out of an iCalendar file. Observances (festivals that are not days off) are ignored.
 * Dates marked "tentative" follow the lunar calendar or a moon sighting, so they are flagged as moving.
 */
export function parseHolidayIcs(ics: string): Holiday[] {
  const unfolded = ics.replace(/\r?\n[ \t]/g, ""); // long lines are folded onto the next line
  const out = new Map<string, Holiday>();
  for (const block of unfolded.split("BEGIN:VEVENT").slice(1)) {
    const date = /DTSTART(?:;[^:\r\n]*)?:(\d{4})(\d{2})(\d{2})/.exec(block);
    const summary = /SUMMARY:([^\r\n]*)/.exec(block)?.[1];
    const desc = /DESCRIPTION:([^\r\n]*)/.exec(block)?.[1] ?? "";
    if (!date || !summary || !/^public holiday/i.test(desc)) continue;
    const tentative = /tentative/i.test(desc) || /\(tentative\)/i.test(summary);
    const name = unescapeIcs(summary).replace(/\s*\(tentative\)/i, "");
    const iso = `${date[1]}-${date[2]}-${date[3]}`;
    out.set(`${iso}|${name}`, { date: iso, name, moves: tentative || undefined });
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Fetches the feed (cached for a day by Next). Empty when it cannot be reached; callers then use the built-in list. */
export async function fetchHolidayFeed(): Promise<Holiday[]> {
  const r = await fetch(FEED, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!r?.ok) return [];
  return parseHolidayIcs(await r.text());
}