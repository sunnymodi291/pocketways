import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const DDL = [
  "CREATE TABLE IF NOT EXISTS polls (id TEXT PRIMARY KEY, title TEXT NOT NULL, options JSONB NOT NULL, created INTEGER NOT NULL, multiple BOOLEAN NOT NULL DEFAULT TRUE, creator TEXT, closes INTEGER)",
  "CREATE TABLE IF NOT EXISTS votes (seq SERIAL, poll_id TEXT NOT NULL, voter TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', picks JSONB NOT NULL, updated INTEGER NOT NULL, user_id TEXT, PRIMARY KEY (poll_id, voter))",
  "CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL)",
  `CREATE TABLE IF NOT EXISTS "user" ("id" TEXT PRIMARY KEY, "name" TEXT, "email" TEXT UNIQUE, "emailVerified" TIMESTAMP, "image" TEXT, "createdAt" TIMESTAMP NOT NULL DEFAULT NOW())`,
  `CREATE TABLE IF NOT EXISTS "account" ("userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE, "type" TEXT NOT NULL, "provider" TEXT NOT NULL, "providerAccountId" TEXT NOT NULL, "refresh_token" TEXT, "access_token" TEXT, "expires_at" INTEGER, "token_type" TEXT, "scope" TEXT, "id_token" TEXT, "session_state" TEXT, PRIMARY KEY ("provider", "providerAccountId"))`,
  `CREATE TABLE IF NOT EXISTS "session" ("sessionToken" TEXT PRIMARY KEY, "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE, "expires" TIMESTAMP NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS "verificationToken" ("identifier" TEXT NOT NULL, "token" TEXT NOT NULL, "expires" TIMESTAMP NOT NULL, PRIMARY KEY ("identifier", "token"))`,
  "CREATE TABLE IF NOT EXISTS user_data (user_id TEXT PRIMARY KEY, saved JSONB NOT NULL DEFAULT '[]', edits JSONB NOT NULL DEFAULT '{}', updated INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS shared_trips (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, dest_id TEXT NOT NULL, from_id TEXT NOT NULL, days INTEGER NOT NULL, travelers INTEGER NOT NULL DEFAULT 2, stay TEXT NOT NULL DEFAULT 'budget', month INTEGER NOT NULL, plan JSONB, created INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS destinations (id TEXT PRIMARY KEY, position INTEGER NOT NULL DEFAULT 0, data JSONB NOT NULL, updated INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS catalog_items (kind TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0, data JSONB NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (kind, id))",
  "CREATE TABLE IF NOT EXISTS chat_threads (user_id TEXT PRIMARY KEY, messages JSONB NOT NULL DEFAULT '[]', updated INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS ai_log (id SERIAL PRIMARY KEY, at INTEGER NOT NULL, source TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', ok BOOLEAN NOT NULL, error TEXT NOT NULL DEFAULT '', prompt_tokens INTEGER NOT NULL DEFAULT 0, completion_tokens INTEGER NOT NULL DEFAULT 0, ms INTEGER NOT NULL DEFAULT 0, tried INTEGER NOT NULL DEFAULT 1, req_left INTEGER, req_limit INTEGER, tok_left INTEGER, tok_limit INTEGER)",
  "CREATE INDEX IF NOT EXISTS ai_log_at_idx ON ai_log (at)",
  "CREATE TABLE IF NOT EXISTS google_calendars (user_id TEXT PRIMARY KEY, calendar_id TEXT NOT NULL, created INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS reminders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, dest_id TEXT NOT NULL, from_id TEXT NOT NULL, start_date TEXT, days INTEGER, month INTEGER, threshold INTEGER, created INTEGER NOT NULL, sent JSONB NOT NULL DEFAULT '{}')",
  "CREATE TABLE IF NOT EXISTS split_groups (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, data JSONB NOT NULL DEFAULT '{}', created INTEGER NOT NULL, updated INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS trip_comments (id SERIAL PRIMARY KEY, trip_id TEXT NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'comment', day INTEGER, status TEXT NOT NULL DEFAULT 'open', created INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS trip_reactions (trip_id TEXT NOT NULL, user_id TEXT NOT NULL, emoji TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (trip_id, user_id, emoji))",
  "CREATE TABLE IF NOT EXISTS staff (email TEXT PRIMARY KEY, role TEXT NOT NULL DEFAULT 'editor', added_by TEXT, created INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS staff_requests (email TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, reminded INTEGER)",
  "CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated INTEGER NOT NULL, updated_by TEXT)",
  "CREATE TABLE IF NOT EXISTS catalog_changes (id SERIAL PRIMARY KEY, kind TEXT NOT NULL, item_id TEXT NOT NULL, data JSONB NOT NULL, author_id TEXT NOT NULL, author_name TEXT NOT NULL DEFAULT '', author_email TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reviewed_by TEXT, reviewed INTEGER, note TEXT, reminded INTEGER)",
  "CREATE TABLE IF NOT EXISTS trip_bookings (id SERIAL PRIMARY KEY, user_id TEXT NOT NULL, dest_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'other', title TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', date TEXT, link TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS affiliate_clicks (id SERIAL PRIMARY KEY, at INTEGER NOT NULL, partner TEXT NOT NULL DEFAULT 'travelpayouts', kind TEXT NOT NULL DEFAULT 'flight', dest TEXT NOT NULL, origin TEXT NOT NULL DEFAULT '', month INTEGER, price INTEGER, mock BOOLEAN NOT NULL DEFAULT FALSE, ref TEXT)",
  "CREATE TABLE IF NOT EXISTS error_log (id SERIAL PRIMARY KEY, fp TEXT NOT NULL UNIQUE, source TEXT NOT NULL, message TEXT NOT NULL, stack TEXT NOT NULL DEFAULT '', path TEXT NOT NULL DEFAULT '', first INTEGER NOT NULL, last INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 1, resolved BOOLEAN NOT NULL DEFAULT FALSE)",
  "CREATE TABLE IF NOT EXISTS fare_history (from_id TEXT NOT NULL, to_id TEXT NOT NULL, month TEXT NOT NULL, day TEXT NOT NULL, price INTEGER NOT NULL, PRIMARY KEY (from_id, to_id, month, day))",
  "CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created INTEGER NOT NULL, welcomed BOOLEAN NOT NULL DEFAULT FALSE)",
  "CREATE TABLE IF NOT EXISTS push_log (id SERIAL PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', user_id TEXT, target TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT 'system', sent INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0)",
  "CREATE INDEX IF NOT EXISTS push_log_at_idx ON push_log (at)",
  "CREATE TABLE IF NOT EXISTS push_scheduled (id SERIAL PRIMARY KEY, at INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, url TEXT NOT NULL DEFAULT '/', audience TEXT NOT NULL, user_id TEXT, target TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, created INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS push_scheduled_at_idx ON push_scheduled (at)",
  "CREATE TABLE IF NOT EXISTS fare_tips (user_id TEXT PRIMARY KEY, from_id TEXT NOT NULL, created INTEGER NOT NULL, sent JSONB NOT NULL DEFAULT '{}')",
  "CREATE TABLE IF NOT EXISTS trip_hubs (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, data JSONB NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS trip_hubs_owner_idx ON trip_hubs (owner)",
  "CREATE TABLE IF NOT EXISTS pack_lists (id TEXT PRIMARY KEY, owner TEXT NOT NULL, dest_id TEXT NOT NULL, from_id TEXT NOT NULL, month INTEGER NOT NULL, days INTEGER NOT NULL, \"group\" TEXT NOT NULL DEFAULT 'friends', data JSONB NOT NULL, updated INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS error_daily (fp TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (fp, day))",
  "CREATE TABLE IF NOT EXISTS funnel_events (id SERIAL PRIMARY KEY, at INTEGER NOT NULL, step TEXT NOT NULL, source TEXT NOT NULL, device TEXT NOT NULL DEFAULT 'unknown', secs INTEGER, vid TEXT)",
  "CREATE TABLE IF NOT EXISTS behavior_events (id SERIAL PRIMARY KEY, at INTEGER NOT NULL, vid TEXT NOT NULL, k TEXT NOT NULL, path TEXT NOT NULL, label TEXT, secs INTEGER NOT NULL DEFAULT 0, device TEXT NOT NULL DEFAULT 'unknown', pid TEXT, x INTEGER, y INTEGER, sel TEXT, rx INTEGER, ry INTEGER, view TEXT)",
  "CREATE TABLE IF NOT EXISTS visit_users (vid TEXT PRIMARY KEY, user_id TEXT NOT NULL, at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS audit_log (id SERIAL PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '')",
];

/** Every table created above. Keep in step with DDL. */
const TABLE_NAMES = ["polls", "votes", "rate_limits", "user", "account", "session", "verificationToken", "user_data", "chat_threads", "shared_trips", "reminders", "destinations", "catalog_items", "split_groups", "trip_comments", "trip_reactions", "staff", "staff_requests", "catalog_changes", "google_calendars", "site_settings", "trip_bookings", "audit_log", "ai_log", "affiliate_clicks", "error_log", "fare_history", "pack_lists", "error_daily", "funnel_events", "behavior_events", "visit_users", "trip_hubs", "fare_tips", "push_subs", "push_log", "push_scheduled"];
const TABLE_COUNT = TABLE_NAMES.length;

// Columns added after the first release. Safe to run on any database: they only add what is missing.
const MIGRATE = [
  "ALTER TABLE polls ADD COLUMN IF NOT EXISTS creator TEXT",
  "ALTER TABLE polls ADD COLUMN IF NOT EXISTS closes INTEGER",
  "ALTER TABLE votes ADD COLUMN IF NOT EXISTS user_id TEXT",
  "ALTER TABLE polls ADD COLUMN IF NOT EXISTS notified INTEGER",
  "CREATE INDEX IF NOT EXISTS trip_comments_trip_idx ON trip_comments (trip_id)",
  "CREATE INDEX IF NOT EXISTS split_groups_owner_idx ON split_groups (owner)",
  "ALTER TABLE staff_requests ADD COLUMN IF NOT EXISTS reminded INTEGER",
  "ALTER TABLE catalog_changes ADD COLUMN IF NOT EXISTS reminded INTEGER",
  "CREATE INDEX IF NOT EXISTS polls_creator_idx ON polls (creator)",
  "CREATE INDEX IF NOT EXISTS votes_user_idx ON votes (user_id)",
  "ALTER TABLE affiliate_clicks ADD COLUMN IF NOT EXISTS ref TEXT",
  "ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS device TEXT NOT NULL DEFAULT 'unknown'",
  "ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS secs INTEGER",
  "ALTER TABLE funnel_events ADD COLUMN IF NOT EXISTS vid TEXT",
  "CREATE INDEX IF NOT EXISTS error_log_last_idx ON error_log (last)",
  "ALTER TABLE behavior_events ADD COLUMN IF NOT EXISTS pid TEXT",
  "ALTER TABLE behavior_events ADD COLUMN IF NOT EXISTS x INTEGER",
  "ALTER TABLE behavior_events ADD COLUMN IF NOT EXISTS y INTEGER",
  "ALTER TABLE behavior_events ADD COLUMN IF NOT EXISTS sel TEXT",
  "ALTER TABLE behavior_events ADD COLUMN IF NOT EXISTS rx INTEGER",
  "ALTER TABLE behavior_events ADD COLUMN IF NOT EXISTS ry INTEGER",
  "ALTER TABLE behavior_events ADD COLUMN IF NOT EXISTS view TEXT",
  "CREATE INDEX IF NOT EXISTS behavior_events_path_idx ON behavior_events (path, k)",
  "CREATE INDEX IF NOT EXISTS behavior_events_pid_idx ON behavior_events (pid)",
  "CREATE INDEX IF NOT EXISTS behavior_events_vid_idx ON behavior_events (vid)",
  "CREATE INDEX IF NOT EXISTS visit_users_user_idx ON visit_users (user_id)",
  "CREATE INDEX IF NOT EXISTS behavior_events_at_idx ON behavior_events (at)",
  "CREATE INDEX IF NOT EXISTS funnel_events_at_idx ON funnel_events (at)",
  "CREATE INDEX IF NOT EXISTS affiliate_clicks_at_idx ON affiliate_clicks (at)",
  "ALTER TABLE push_subs ADD COLUMN IF NOT EXISTS ua TEXT",
  "ALTER TABLE push_log ADD COLUMN IF NOT EXISTS opened INTEGER NOT NULL DEFAULT 0",
  "CREATE INDEX IF NOT EXISTS trip_bookings_user_idx ON trip_bookings (user_id, dest_id)",
];
const MIGRATED_COLUMNS = 19;
/** Changes whenever a table or a migrated column is added, so a server that stays running checks the database again. */
const SCHEMA_VERSION = TABLE_COUNT * 100 + MIGRATED_COLUMNS;

export class DbNotConfigured extends Error {
  constructor() {
    super("DATABASE_URL is not set (use your Neon connection string)");
  }
}

function init() {
  const url = process.env.DATABASE_URL;
  if (!url || !/^postgres(ql)?:\/\//.test(url)) throw new DbNotConfigured();
  const client = neon(url);
  const db = drizzle({ client, schema });
  // Tables are created on first use, so a fresh Neon database needs no manual setup.
  // One cheap lookup tells us whether they already exist, so a cold start costs a single round trip
  // instead of nine. If any is missing, all are created in one batched request.
  const ready = (async () => {
    const rows = (await client.query(
      "SELECT (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN (" +
        TABLE_NAMES.map((t) => `'${t}'`).join(",") +
        "))::int AS n, " +
        "(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'public' AND ((table_name = 'polls' AND column_name IN ('creator','closes','notified')) OR (table_name = 'votes' AND column_name = 'user_id') OR (table_name IN ('staff_requests','catalog_changes') AND column_name = 'reminded') OR (table_name = 'funnel_events' AND column_name IN ('device','secs','vid')) OR (table_name = 'affiliate_clicks' AND column_name = 'ref') OR (table_name = 'behavior_events' AND column_name IN ('pid','x','y','sel','rx','ry','view')) OR (table_name = 'push_subs' AND column_name = 'ua') OR (table_name = 'push_log' AND column_name = 'opened')))::int AS c",
    )) as { n: number; c: number }[];
    if (rows[0]?.n === TABLE_COUNT && rows[0]?.c === MIGRATED_COLUMNS) return;
    await client.transaction([...DDL, ...MIGRATE].map((q) => client.query(q)));
  })();
  return { db, ready };
}

const g = globalThis as unknown as { __twdb?: ReturnType<typeof init>; __twdbTables?: number };

export async function getDb() {
  // A server that stays running (the dev server after you pull new code) keeps its old connection, which checked an
  // older list of tables. When the list has grown, check again so new tables appear without a restart.
  if (g.__twdb && g.__twdbTables !== SCHEMA_VERSION) g.__twdb = undefined;
  g.__twdbTables = SCHEMA_VERSION;
  const inst = (g.__twdb ??= init());
  try {
    await inst.ready;
  } catch (e) {
    g.__twdb = undefined; // let the next request retry the setup
    throw e;
  }
  return inst.db;
}