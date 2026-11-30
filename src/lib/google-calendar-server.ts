export const TRIP_CALENDAR_NAME = "Pocketways trips";
const API = "https://www.googleapis.com/calendar/v3";

export interface TripDay { title: string; description: string }
export type AddResult = { ok: true; created: number; calendarId: string } | { ok: false; error: "needs_calendar_scope" | "google_error"; message: string };

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** One all-day event for each day of the trip, starting on `start` (YYYY-MM-DD). */
export const eventsFor = (title: string, start: string, days: TripDay[]) =>
  days.map((d, i) => ({ summary: `${title} · ${d.title}`, description: d.description, start: { date: addDays(start, i) }, end: { date: addDays(start, i + 1) } }));

const call = (token: string, path: string, body: unknown) =>
  fetch(`${API}${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) }).catch(() => null);

/**
 * Adds a trip to the person's "Pocketways trips" calendar, making that calendar the first time (and again if they deleted
 * it). `saveCalendarId` remembers its id for next time. Uses only the permission to work with calendars the app made.
 */
export async function addTripToCalendar(o: {
  token: string; calendarId: string | null; saveCalendarId: (id: string) => Promise<void>;
  title: string; start: string; days: TripDay[];
}): Promise<AddResult> {
  let id = o.calendarId;
  const make = async (): Promise<AddResult | null> => {
    const r = await call(o.token, "/calendars", { summary: TRIP_CALENDAR_NAME, description: "Trips planned with Pocketways" });
    if (r?.status === 401 || r?.status === 403) return { ok: false, error: "needs_calendar_scope", message: "Calendar access is needed" };
    if (!r?.ok) return { ok: false, error: "google_error", message: "Google could not create the Pocketways trips calendar" };
    id = ((await r.json().catch(() => ({}))) as { id?: string }).id ?? null;
    if (!id) return { ok: false, error: "google_error", message: "Google did not return the new calendar" };
    await o.saveCalendarId(id);
    return null;
  };
  if (!id) { const bad = await make(); if (bad) return bad; }

  const events = eventsFor(o.title, o.start, o.days);
  let created = 0;
  for (const [i, ev] of events.entries()) {
    let r = await call(o.token, `/calendars/${encodeURIComponent(id!)}/events`, ev);
    if (r?.status === 404 || r?.status === 410) { // the person deleted the calendar: make a new one and carry on
      const bad = await make();
      if (bad) return bad;
      r = await call(o.token, `/calendars/${encodeURIComponent(id!)}/events`, ev);
    }
    if (r?.status === 401 || r?.status === 403) return { ok: false, error: "needs_calendar_scope", message: "Calendar access is needed" };
    if (!r?.ok) return { ok: false, error: "google_error", message: `Google Calendar rejected day ${i + 1}` };
    created++;
  }
  return { ok: true, created, calendarId: id! };
}