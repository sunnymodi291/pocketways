/**
 * The only Google Calendar permission Pocketways asks for. It lets the app create its own calendar ("Pocketways trips")
 * and add events to it, and nothing else: it cannot see, change or delete anything in the person's other calendars.
 * Google does not treat it as a sensitive permission, so it needs no verification review and shows no "unverified app" warning.
 */
export const CAL_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";