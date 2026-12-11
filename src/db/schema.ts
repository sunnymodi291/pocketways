import { boolean, integer, jsonb, pgTable, primaryKey, serial, text, timestamp } from "drizzle-orm/pg-core";
import type { DayPlan } from "@/lib/engine";
import type { HubData } from "@/lib/hub";
import type { Destination } from "@/lib/types";

export interface PollOption {
  id: string;
  from: string;
  days: number;
}

export const polls = pgTable("polls", {
  id: text("id").primaryKey(), // 8 hex chars
  title: text("title").notNull(),
  options: jsonb("options").$type<PollOption[]>().notNull(),
  created: integer("created").notNull(), // unix seconds
  /** true: tick every trip you like; false: one choice per voter */
  multiple: boolean("multiple").notNull().default(true),
  /** the signed-in user who created it (empty for polls made before accounts were linked) */
  creator: text("creator"),
  /** when voting closes (unix seconds). Empty: open until the poll expires after 60 days. Ending a poll sets this to now. */
  closes: integer("closes"),
  /** when the results were emailed to the creator and voters (unix seconds). Empty: not yet. */
  notified: integer("notified"),
});

export const votes = pgTable(
  "votes",
  {
    /** insertion order: an upsert keeps its row, so "Friend 1" stays the first unnamed voter */
    seq: serial("seq"),
    pollId: text("poll_id").notNull(),
    voter: text("voter").notNull(), // random id kept in the voter's browser
    name: text("name").notNull().default(""),
    picks: jsonb("picks").$type<string[]>().notNull(),
    updated: integer("updated").notNull(),
    /** set when the voter was signed in, so the poll shows up under My polls */
    userId: text("user_id"),
  },
  (t) => [primaryKey({ columns: [t.pollId, t.voter] })],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(), // ip + hour bucket
  count: integer("count").notNull(),
});

/** A signed-in user's saved trips and edited itineraries, synced across devices. */
export interface SavedTripRow {
  id: string;
  from: string;
  days: number;
  travelers?: number;
  stay?: string;
  savedAt?: number;
}
export const userData = pgTable("user_data", {
  userId: text("user_id").primaryKey(), // Auth.js user id
  saved: jsonb("saved").$type<SavedTripRow[]>().notNull().default([]),
  edits: jsonb("edits").$type<Record<string, DayPlan[]>>().notNull().default({}),
  updated: integer("updated").notNull(),
});

/** One signed-in person's conversation with the trip assistant, so it follows them across devices. */
export const chatThreads = pgTable("chat_threads", {
  userId: text("user_id").primaryKey(),
  messages: jsonb("messages").$type<{ role: "user" | "assistant"; text: string; at: number; places?: string[]; filters?: Record<string, unknown>; error?: boolean; links?: unknown[] }[]>().notNull().default([]),
  updated: integer("updated").notNull(),
});

/* ---------- Auth.js tables (names and columns follow the Drizzle adapter) ---------- */
export const authUsers = pgTable("user", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  createdAt: timestamp("createdAt", { mode: "date" }).notNull().defaultNow(),
});

export const authAccounts = pgTable(
  "account",
  {
    userId: text("userId").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
    type: text("type").$type<"oauth" | "oidc" | "email" | "webauthn">().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (a) => [primaryKey({ columns: [a.provider, a.providerAccountId] })],
);

export const authSessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const authVerificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (v) => [primaryKey({ columns: [v.identifier, v.token] })],
);

/** A trip shared as a public read-only page (/t/:id). The plan is the sharer's edited itinerary, if they edited it. */
export const sharedTrips = pgTable("shared_trips", {
  id: text("id").primaryKey(), // 8 hex chars
  userId: text("user_id").notNull(),
  destId: text("dest_id").notNull(),
  fromId: text("from_id").notNull(),
  days: integer("days").notNull(),
  travelers: integer("travelers").notNull().default(2),
  stay: text("stay").notNull().default("budget"),
  month: integer("month").notNull(),
  plan: jsonb("plan").$type<DayPlan[] | null>(),
  created: integer("created").notNull(),
});

/** Email reminders a signed-in user asked for: a trip start date, or a fare to watch. */
export const reminders = pgTable("reminders", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  kind: text("kind").$type<"trip" | "fare">().notNull(),
  destId: text("dest_id").notNull(),
  fromId: text("from_id").notNull(),
  /** trip reminders: first day of the trip, YYYY-MM-DD */
  startDate: text("start_date"),
  days: integer("days"),
  /** fare alerts: month to fly (1-12) and the return price (INR) to beat */
  month: integer("month"),
  threshold: integer("threshold"),
  created: integer("created").notNull(),
  /** what has already been emailed, so nothing is sent twice */
  sent: jsonb("sent").$type<Record<string, string>>().notNull().default({}),
});

/** Destination content (costs, highlights, tips). Seeded from the built-in list the first time the table is empty. */
export const destinations = pgTable("destinations", {
  id: text("id").primaryKey(),
  /** order in lists and the sitemap */
  position: integer("position").notNull().default(0),
  data: jsonb("data").$type<Destination>().notNull(),
  updated: integer("updated").notNull(),
});

/** Editors: people an admin let into the dashboard with limited access. Admins themselves come from ADMIN_EMAILS. */
export const staff = pgTable("staff", {
  email: text("email").primaryKey(), // lower case
  role: text("role").notNull().default("editor"),
  addedBy: text("added_by"),
  created: integer("created").notNull(),
});

/** Someone asking an admin for editor access. Removed when an admin approves or declines it. */
export const staffRequests = pgTable("staff_requests", {
  email: text("email").primaryKey(), // lower case
  userId: text("user_id").notNull(),
  name: text("name").notNull().default(""),
  note: text("note").notNull().default(""),
  created: integer("created").notNull(),
  /** when the admins were reminded once about this request (unix seconds) */
  reminded: integer("reminded"),
});

/** A change an editor made to a destination, city or vibe. It goes live only after an admin approves it. */
export const catalogChanges = pgTable("catalog_changes", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(), // destination | origin | vibe
  itemId: text("item_id").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  authorId: text("author_id").notNull(),
  authorName: text("author_name").notNull().default(""),
  authorEmail: text("author_email").notNull().default(""),
  created: integer("created").notNull(),
  status: text("status").$type<"pending" | "approved" | "rejected">().notNull().default("pending"),
  reviewedBy: text("reviewed_by"),
  reviewed: integer("reviewed"),
  note: text("note"),
  /** when the admins were reminded once about this waiting change (unix seconds) */
  reminded: integer("reminded"),
});

/** Home cities and trip vibes: `kind` is "origin" or "vibe". */
export const catalogItems = pgTable(
  "catalog_items",
  {
    kind: text("kind").notNull(),
    id: text("id").notNull(),
    position: integer("position").notNull().default(0),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    updated: integer("updated").notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.id] })],
);

/** The "Pocketways trips" calendar the app made in a person's Google Calendar, so later trips go into the same one. */
export const googleCalendars = pgTable("google_calendars", {
  userId: text("user_id").primaryKey(),
  calendarId: text("calendar_id").notNull(),
  created: integer("created").notNull(),
});

/** A group expense sheet for a trip: who paid what and who owes whom. `data` is owned by lib/split.ts. */
export const splitGroups = pgTable("split_groups", {
  id: text("id").primaryKey(), // 8 hex chars
  owner: text("owner").notNull(),
  title: text("title").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  created: integer("created").notNull(),
  updated: integer("updated").notNull(),
});

/** Admin switches (emails and features). One row per setting that was changed from its default; see lib/settings-defs.ts. */
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<boolean | number | string>().notNull(),
  updated: integer("updated").notNull(),
  updatedBy: text("updated_by"),
});

/** A comment or a suggested change on a shared trip page (/t/:id). */
export const tripComments = pgTable("trip_comments", {
  id: serial("id").primaryKey(),
  tripId: text("trip_id").notNull(),
  userId: text("user_id").notNull(),
  name: text("name").notNull().default(""),
  body: text("body").notNull(),
  /** "comment" or "suggestion" (a change someone wants made to the plan) */
  kind: text("kind").$type<"comment" | "suggestion">().notNull().default("comment"),
  /** the trip day the note is about, if any (1-based) */
  day: integer("day"),
  /** suggestions: the owner marks them done */
  status: text("status").$type<"open" | "done">().notNull().default("open"),
  created: integer("created").notNull(),
});

/** One emoji reaction per person per emoji on a shared trip page. */
export const tripReactions = pgTable(
  "trip_reactions",
  {
    tripId: text("trip_id").notNull(),
    userId: text("user_id").notNull(),
    emoji: text("emoji").notNull(),
    created: integer("created").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tripId, t.userId, t.emoji] })],
);

/** A booking a signed-in person keeps for one of their trips: a ticket, a stay, a confirmation code or a link to it. */
export const tripBookings = pgTable("trip_bookings", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  /** the destination the trip is to */
  destId: text("dest_id").notNull(),
  kind: text("kind").notNull().default("other"),
  title: text("title").notNull(),
  /** confirmation or PNR code */
  ref: text("ref").notNull().default(""),
  /** the day it is for, YYYY-MM-DD */
  date: text("date"),
  /** where the booking can be opened online */
  link: text("link").notNull().default(""),
  note: text("note").notNull().default(""),
  created: integer("created").notNull(),
});

/** Who changed which admin setting and when. Append only: nothing in the app edits or removes a row. */
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  at: integer("at").notNull(),
  /** the admin's email */
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  detail: text("detail").notNull().default(""),
});

/** One row per call to Groq: counts and labels only, never what was asked or answered. Shown on the admin Waymate page. */
export const aiLog = pgTable("ai_log", {
  id: serial("id").primaryKey(),
  at: integer("at").notNull(),
  /** where the call came from: chat (Waymate), assist (the Ask bar), draft (admin drafts) */
  source: text("source").notNull(),
  /** a short label such as "weather" or "fare" for the kind of question */
  note: text("note").notNull().default(""),
  model: text("model").notNull().default(""),
  ok: boolean("ok").notNull(),
  error: text("error").notNull().default(""),
  promptTokens: integer("prompt_tokens").notNull().default(0),
  completionTokens: integer("completion_tokens").notNull().default(0),
  ms: integer("ms").notNull().default(0),
  /** how many models were tried before one answered */
  tried: integer("tried").notNull().default(1),
  /** what Groq said was left of the allowance after this call */
  reqLeft: integer("req_left"), reqLimit: integer("req_limit"), tokLeft: integer("tok_left"), tokLimit: integer("tok_limit"),
});

/**
 * One row each time someone presses an affiliate booking link (today: "Book this fare", through Travelpayouts).
 * Holds the route and price only: no name, account, address or device, so it is not personal data.
 */
export const affiliateClicks = pgTable("affiliate_clicks", {
  id: serial("id").primaryKey(),
  at: integer("at").notNull(),
  partner: text("partner").notNull().default("travelpayouts"),
  kind: text("kind").notNull().default("flight"),
  dest: text("dest").notNull(),
  origin: text("origin").notNull().default(""),
  month: integer("month"),
  /** the return fare shown on the button, in rupees */
  price: integer("price"),
  /** the demo fare (no real token) rather than a live one */
  mock: boolean("mock").notNull().default(false),
  /** the page the person was on when they pressed it, e.g. /guides/goa */
  ref: text("ref"),
});

/** A packing list shared with a group by link: the trip it is for, and what has been ticked and added. */
/** A group trip hub: friends vote on where and when, the organiser locks the winners, and it points at the packing list and split sheet. See lib/hub.ts. */
export const tripHubs = pgTable("trip_hubs", {
  id: text("id").primaryKey(), // 8 hex chars
  owner: text("owner").notNull(),
  title: text("title").notNull(),
  data: jsonb("data").$type<HubData>().notNull(),
  created: integer("created").notNull(),
  updated: integer("updated").notNull(),
});

export const packLists = pgTable("pack_lists", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  destId: text("dest_id").notNull(),
  fromId: text("from_id").notNull(),
  month: integer("month").notNull(),
  days: integer("days").notNull(),
  group: text("group").notNull().default("friends"),
  data: jsonb("data").$type<{ done: string[]; extra: string[]; extraDone: string[] }>().notNull(),
  updated: integer("updated").notNull(),
});

/** One step of a visit and where the visit came from, for the source funnel in Analytics. Nothing about the person. */
export const funnelEvents = pgTable("funnel_events", {
  id: serial("id").primaryKey(),
  at: integer("at").notNull(),
  /** visit, trip, fare or book */
  step: text("step").notNull(),
  /** a short word such as google, instagram or direct */
  source: text("source").notNull(),
  /** mobile, tablet, desktop (from the screen width) or unknown for older rows */
  device: text("device").notNull().default("unknown"),
  /** seconds since the visit began when this step happened (empty for the visit itself and older rows) */
  secs: integer("secs"),
  /** a random word made fresh for each browser tab visit (never stored on the device beyond the tab), so one visit's steps can be read together */
  vid: text("vid"),
});

/** How many times each error happened on each day, so the Errors page can show its history. */
export const errorDaily = pgTable("error_daily", {
  fp: text("fp").notNull(),
  /** the day, India time, like 2026-12-08 */
  day: text("day").notNull(),
  count: integer("count").notNull().default(1),
}, (t) => [primaryKey({ columns: [t.fp, t.day] })]);

/** The cheapest live fare seen for a route and month, one row per day, so people can see if now is a good price. */
/** People who turned on price-drop tips: they get an email when a place they saved is clearly cheaper than usual. See lib/fare-tips.ts. */
export const fareTips = pgTable("fare_tips", {
  userId: text("user_id").primaryKey(),
  /** the city they fly from */
  fromId: text("from_id").notNull(),
  created: integer("created").notNull(),
  /** route and month already mentioned, with the day, so nothing is repeated */
  sent: jsonb("sent").$type<Record<string, string>>().notNull().default({}),
});

export const fareHistory = pgTable("fare_history", {
  fromId: text("from_id").notNull(),
  toId: text("to_id").notNull(),
  /** the travel month, like 2026-12 */
  month: text("month").notNull(),
  /** the day it was seen (India time), like 2026-12-08 */
  day: text("day").notNull(),
  price: integer("price").notNull(),
}, (t) => [primaryKey({ columns: [t.fromId, t.toId, t.month, t.day] })]);

/** Errors from the server, the cron job and people's browsers. One row per kind of error, with a running count. */
export const errorLog = pgTable("error_log", {
  id: serial("id").primaryKey(),
  /** a short hash of where and what, so the same error is one row */
  fp: text("fp").notNull().unique(),
  source: text("source").notNull(),
  message: text("message").notNull(),
  stack: text("stack").notNull().default(""),
  path: text("path").notNull().default(""),
  first: integer("first").notNull(),
  last: integer("last").notNull(),
  count: integer("count").notNull().default(1),
  resolved: boolean("resolved").notNull().default(false),
});

/** One thing a visitor did, for the User journeys page: opened a page, clicked a control, or clicked something that is not clickable. No identity. */
export const behaviorEvents = pgTable("behavior_events", {
  id: serial("id").primaryKey(),
  at: integer("at").notNull(),
  /** the random per-tab visit word */
  vid: text("vid").notNull(),
  /** v = page view, c = click on a control, d = click on something that is not clickable */
  k: text("k").notNull(),
  /** the page, with ids replaced (/pack/:id) and no query string */
  path: text("path").notNull(),
  /** the name of the thing clicked (a button's text or label), never typed text */
  label: text("label"),
  secs: integer("secs").notNull().default(0),
  device: text("device").notNull().default("unknown"),
  /** a random id for the device, made only after the visitor agreed; lets a returning visitor be told from a new one */
  pid: text("pid"),
  /** where on the screen a click landed, in thousandths of the window width and height (0-1000), for heatmaps */
  x: integer("x"),
  y: integer("y"),
  /** the element that was clicked (a short path) and where in it, in thousandths of its width and height: the heatmap finds the element again and draws the dot on it */
  sel: text("sel"),
  rx: integer("rx"),
  ry: integer("ry"),
  /** the screen inside the page the click was in, when the app marks one (data-view), like "results" */
  view: text("view"),
});

/** Which signed-in account a visit belongs to, so an admin can see what a given user did. Only set while the person is signed in. */
export const visitUsers = pgTable("visit_users", {
  vid: text("vid").primaryKey(),
  userId: text("user_id").notNull(),
  at: integer("at").notNull(),
});

/** A device that agreed to notifications. `userId` is empty for people who are not signed in. */
export const pushSubs = pgTable("push_subs", {
  endpoint: text("endpoint").primaryKey(),
  userId: text("user_id"),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  created: integer("created").notNull(),
  /** the "app installed" message was already sent to this device */
  welcomed: boolean("welcomed").notNull().default(false),
  /** the browser's user-agent text, shortened, so the admin can tell devices apart */
  ua: text("ua"),
});

/** Every notification the app sent: automatic ones and ones an admin sent by hand. Old rows are pruned after 90 days. */
export const pushLog = pgTable("push_log", {
  id: serial("id").primaryKey(),
  at: integer("at").notNull(),
  /** fareAlert, fareTip, tripReminder, install, welcome or manual */
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  /** the person it was for, when it was for one */
  userId: text("user_id"),
  /** who it went to in words: "everyone", "admins", "signed-in people", "one person", "just me"; empty for an automatic one-person alert */
  target: text("target").notNull().default(""),
  /** the admin's email for a manual send, "system" otherwise */
  by: text("by").notNull().default("system"),
  sent: integer("sent").notNull().default(0),
  total: integer("total").notNull().default(0),
  /** how many times someone tapped it */
  opened: integer("opened").notNull().default(0),
});

/** A notification an admin wrote now to send later. Removed once it is sent or cancelled. */
export const pushScheduled = pgTable("push_scheduled", {
  id: serial("id").primaryKey(),
  /** when to send, unix seconds */
  at: integer("at").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  url: text("url").notNull().default("/"),
  /** all, admins or user */
  audience: text("audience").notNull(),
  userId: text("user_id"),
  /** who it is for in words, for the list */
  target: text("target").notNull().default(""),
  by: text("by").notNull(),
  created: integer("created").notNull(),
});
