import { afterEach, describe, expect, it, vi } from "vitest";
import { CAL_SCOPE } from "@/lib/google-scope";
import { TRIP_CALENDAR_NAME, addTripToCalendar, eventsFor } from "@/lib/google-calendar-server";

const days = [{ title: "Day 1: Arrive", description: "Check in" }, { title: "Day 2: Beaches", description: "Fort Aguada" }, { title: "Day 3: Home", description: "Fly back" }];
const json = (status: number, body: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe("calendar permission", () => {
  it("asks only for the narrow permission to work with calendars the app made", () => {
    expect(CAL_SCOPE).toBe("https://www.googleapis.com/auth/calendar.app.created");
    expect(CAL_SCOPE).not.toMatch(/calendar\.events|\/calendar$/);
  });
});

describe("trip events", () => {
  it("makes one all-day event per day, on consecutive dates, across month ends", () => {
    const ev = eventsFor("Goa", "2026-12-30", days);
    expect(ev.map((e) => e.start.date)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(ev.map((e) => e.end.date)).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(ev[1].summary).toBe("Goa · Day 2: Beaches");
    expect(ev[1].description).toBe("Fort Aguada");
  });
});

describe("adding a trip to the Pocketways trips calendar", () => {
  afterEach(() => vi.unstubAllGlobals());
  const run = (fetchImpl: ReturnType<typeof vi.fn>, calendarId: string | null = null) => {
    vi.stubGlobal("fetch", fetchImpl);
    const saved: string[] = [];
    return { saved, p: addTripToCalendar({ token: "tok", calendarId, saveCalendarId: async (id) => { saved.push(id); }, title: "Goa", start: "2026-12-30", days }) };
  };
  const urls = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String(c[0]).replace("https://www.googleapis.com/calendar/v3", ""));

  it("makes the calendar the first time, remembers it, and adds every day to it", async () => {
    const f = vi.fn(async (url: string, _init?: RequestInit) => (String(url).endsWith("/calendars") ? json(200, { id: "cal123" }) : json(200)));
    const { saved, p } = run(f);
    expect(await p).toEqual({ ok: true, created: 3, calendarId: "cal123" });
    expect(saved).toEqual(["cal123"]);
    expect(urls(f)).toEqual(["/calendars", ...Array(3).fill("/calendars/cal123/events")]);
    const make = JSON.parse(String((f.mock.calls[0][1] as RequestInit).body));
    expect(make.summary).toBe(TRIP_CALENDAR_NAME);
    expect((f.mock.calls[0][1] as RequestInit).headers).toMatchObject({ Authorization: "Bearer tok" });
  });

  it("reuses the calendar it made before, without making another", async () => {
    const f = vi.fn(async () => json(200));
    const { saved, p } = run(f, "cal-old");
    expect((await p).ok).toBe(true);
    expect(urls(f).every((u) => u === "/calendars/cal-old/events")).toBe(true);
    expect(saved).toEqual([]);
  });

  it("makes a new calendar if the person deleted theirs, and carries on", async () => {
    let first = true;
    const f = vi.fn(async (url: string) => {
      if (String(url).endsWith("/calendars")) return json(200, { id: "cal-new" });
      if (String(url).includes("cal-gone")) return json(404);
      if (first) first = false;
      return json(200);
    });
    const { saved, p } = run(f, "cal-gone");
    expect(await p).toEqual({ ok: true, created: 3, calendarId: "cal-new" });
    expect(saved).toEqual(["cal-new"]);
  });

  it("asks for access again when Google says the permission is missing", async () => {
    expect(await run(vi.fn(async () => json(403))).p).toMatchObject({ ok: false, error: "needs_calendar_scope" });
    expect(await run(vi.fn(async () => json(401)), "cal1").p).toMatchObject({ ok: false, error: "needs_calendar_scope" });
  });

  it("reports which day Google refused, and a failure to make the calendar", async () => {
    let n = 0;
    const f = vi.fn(async (url: string) => (String(url).endsWith("/calendars") ? json(200, { id: "c" }) : ++n === 2 ? json(500) : json(200)));
    expect(await run(f).p).toMatchObject({ ok: false, error: "google_error", message: "Google Calendar rejected day 2" });
    expect(await run(vi.fn(async () => json(500))).p).toMatchObject({ ok: false, error: "google_error" });
    expect(await run(vi.fn(async () => { throw new Error("offline"); })).p).toMatchObject({ ok: false, error: "google_error" });
  });
});
import { connectGoogleCalendar } from "@/lib/google-calendar";

describe("asking for calendar access", () => {
  it("requests only the narrow permission, and does not pull back permissions granted before", async () => {
    const signIn = vi.fn(async () => undefined);
    vi.doMock("next-auth/react", () => ({ signIn }));
    vi.resetModules();
    vi.stubGlobal("location", { href: "https://example.test/account" });
    const { connectGoogleCalendar: connect } = await import("@/lib/google-calendar");
    await connect();
    const [provider, , params] = signIn.mock.calls[0] as unknown as [string, unknown, Record<string, string>];
    expect(provider).toBe("google");
    expect(params.scope.split(" ")).toEqual(["openid", "email", "profile", "https://www.googleapis.com/auth/calendar.app.created"]);
    expect(params).not.toHaveProperty("include_granted_scopes");
    expect(params.scope).not.toMatch(/calendar\.events/);
    vi.unstubAllGlobals();
    vi.doUnmock("next-auth/react");
  });
  it("exports the function the account page and trip page use", () => expect(typeof connectGoogleCalendar).toBe("function"));
});
