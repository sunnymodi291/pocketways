/**
 * Every setting the admin can change. No database or server code here, so the admin page and the server share it.
 * A setting nobody has touched uses its default, so a fresh install behaves exactly as before.
 * Switches are on/off, limits are whole numbers within a range, and messages are short text.
 */

export type SettingGroup = "site" | "email" | "features" | "limits" | "push";

interface Base { key: string; group: SettingGroup; label: string; /** what it does, in plain words */ blurb: string }
export type SettingDef =
  | (Base & { kind: "bool"; default: boolean })
  | (Base & { kind: "number"; default: number; min: number; max: number; unit?: string })
  | (Base & { kind: "text"; default: string; max: number; placeholder?: string });

export const SETTING_DEFS = [
  // site
  { key: "maintenance.on", kind: "bool", group: "site", label: "Maintenance mode", blurb: "Visitors see a \"back soon\" page instead of the site. The admin area, sign-in and the daily job keep working, so you can still turn it off.", default: false },
  { key: "maintenance.message", kind: "text", group: "site", label: "Maintenance message", blurb: "Shown to visitors during maintenance. Leave empty for the standard message.", default: "", max: 300, placeholder: "We are making Pocketways better and will be back shortly." },
  { key: "banner.message", kind: "text", group: "site", label: "Notice banner", blurb: "A short notice shown to every visitor, like \"Emails are delayed today\". Visitors can close it. Leave empty for no notice.", default: "", max: 200, placeholder: "Booking emails are running late today." },
  { key: "signups.open", kind: "bool", group: "site", label: "Allow new sign-ups", blurb: "Off: people who already have an account can still sign in, but nobody new can join. Admins and editors can always sign in.", default: true },

  // emails: the first one is the master switch
  { key: "email.all", kind: "bool", group: "email", label: "Send emails", blurb: "The master switch. Off stops every email below, whatever their own switches say.", default: true },
  { key: "limit.emailsPerDay", kind: "number", group: "email", label: "Daily email limit", blurb: "The most emails the app sends in a day. Set it a little under your Brevo allowance (300 a day on the free plan). Once it is reached, emails wait for tomorrow instead of failing.", default: 300, min: 1, max: 100000 },
  { key: "email.tripReminder", kind: "bool", group: "email", label: "Trip reminder (day before)", blurb: "The plan emailed to a traveller the day before a trip they set a reminder for.", default: true },
  { key: "email.weatherAlert", kind: "bool", group: "email", label: "Weather heads-up", blurb: "Warns a traveller when bad weather is forecast during their trip.", default: true },
  { key: "email.fareAlert", kind: "bool", group: "email", label: "Fare alerts", blurb: "Tells a traveller when a flight price drops below the limit they set.", default: true },
  { key: "email.fareTip", kind: "bool", group: "email", label: "Price-drop tips", blurb: "Emails people who turned tips on when a place they saved is clearly cheaper than usual.", default: true },
  { key: "email.weeklyDigest", kind: "bool", group: "email", label: "Weekly digest", blurb: "A Monday email to people with a fare alert or a trip reminder: how their fares moved and what is coming up. Only sent when there is something to say.", default: true },
  { key: "email.pollResults", kind: "bool", group: "email", label: "Poll results", blurb: "Sent to the creator and voters when a poll ends. Polls that end while this is off are emailed once it is back on, if they ended recently.", default: true },
  { key: "email.tripComment", kind: "bool", group: "email", label: "Comments on shared trips", blurb: "Tells the owner of a shared trip when someone comments or suggests a change.", default: true },
  { key: "email.adminAlerts", kind: "bool", group: "email", label: "Alerts to admins", blurb: "Editor requests, changes waiting for approval and the daily reminder about what is still waiting.", default: true },
  { key: "email.editorNotices", kind: "bool", group: "email", label: "Notices to editors", blurb: "Admin or editor access given or removed, a request declined, and a change that was not approved.", default: true },

  // features: what visitors can create
  { key: "feature.polls", kind: "bool", group: "features", label: "Group polls", blurb: "Off: nobody can start a new poll. Existing polls still open and take votes.", default: true },
  { key: "feature.split", kind: "bool", group: "features", label: "Split costs", blurb: "Off: nobody can start a new split sheet. Existing sheets still work.", default: true },
  { key: "feature.share", kind: "bool", group: "features", label: "Share trip links", blurb: "Off: nobody can create a new public trip link. Existing links still open.", default: true },
  { key: "feature.comments", kind: "bool", group: "features", label: "Comments and reactions on shared trips", blurb: "Off: nobody can add comments, suggestions or reactions. What is already there stays visible.", default: true },
  { key: "feature.reminders", kind: "bool", group: "features", label: "Reminders and fare alerts", blurb: "Off: nobody can set a new reminder or fare alert. Ones already set keep working (turn the matching email off to pause them).", default: true },
  { key: "feature.chat", kind: "bool", group: "features", label: "Trip chat", blurb: "Off: the AI trip assistant stops answering. The search bar and the planner keep working.", default: true },
  { key: "feature.editorRequests", kind: "bool", group: "features", label: "Editor requests", blurb: "Off: the \"become an editor\" request stops accepting new requests.", default: true },

  // limits: how much one person or address can do. Lowering a limit never removes what already exists.
  { key: "limit.pollsPerHour", kind: "number", group: "limits", label: "Polls per hour, per address", blurb: "How many polls one internet address can start in an hour.", default: 30, min: 1, max: 1000 },
  { key: "limit.pollVoters", kind: "number", group: "limits", label: "Voters per poll", blurb: "After this many people have voted, a poll takes no new voters.", default: 200, min: 2, max: 5000 },
  { key: "limit.splitPerHour", kind: "number", group: "limits", label: "Split sheets per hour, per address", blurb: "How many split sheets one internet address can start in an hour.", default: 20, min: 1, max: 1000 },
  { key: "limit.splitPerOwner", kind: "number", group: "limits", label: "Split sheets per person", blurb: "How many split sheets one person can own at a time.", default: 100, min: 1, max: 10000 },
  { key: "limit.sharesPerHour", kind: "number", group: "limits", label: "Share links per hour, per person", blurb: "How many new trip links one person can create in an hour.", default: 20, min: 1, max: 1000 },
  { key: "limit.sharesPerUser", kind: "number", group: "limits", label: "Share links per person", blurb: "How many trip links one person can have at a time.", default: 100, min: 1, max: 10000 },
  { key: "limit.remindersPerUser", kind: "number", group: "limits", label: "Reminders per person", blurb: "How many reminders and fare alerts one person can keep.", default: 20, min: 1, max: 1000 },
  { key: "limit.commentsPerHour", kind: "number", group: "limits", label: "Comments per hour, per person", blurb: "How many comments and suggestions one person can post in an hour.", default: 10, min: 1, max: 1000 },

  // push notifications (managed on the Notifications page): the first one is the master switch
  { key: "push.all", kind: "bool", group: "push", label: "Send notifications", blurb: "The master switch. Off stops every notification below, including ones you send by hand.", default: true },
  { key: "push.fareAlert", kind: "bool", group: "push", label: "Fare alerts", blurb: "Tells a traveller when a flight price drops below the limit they set.", default: true },
  { key: "push.fareTip", kind: "bool", group: "push", label: "Price-drop tips", blurb: "Tells people who turned tips on when a place they saved is clearly cheaper than usual.", default: true },
  { key: "push.tripReminder", kind: "bool", group: "push", label: "Trip reminder (day before)", blurb: "A reminder the day before a trip they set a reminder for.", default: true },
  { key: "push.install", kind: "bool", group: "push", label: "New app installs", blurb: "Tells admins when someone adds the app to their home screen, and welcomes that person.", default: true },
] as const satisfies readonly SettingDef[];

export type SettingKey = (typeof SETTING_DEFS)[number]["key"];
type DefOf<K extends SettingKey> = Extract<(typeof SETTING_DEFS)[number], { key: K }>;
export type SettingValue<K extends SettingKey = SettingKey> = DefOf<K>["kind"] extends "bool" ? boolean : DefOf<K>["kind"] extends "number" ? number : string;
export type Settings = { [K in SettingKey]: SettingValue<K> };

type Suffix<P extends string, K = SettingKey> = K extends `${P}.${infer S}` ? S : never;
/** The kinds of email, without the master switch. */
export type EmailKind = Exclude<Suffix<"email">, "all">;
export type FeatureKey = Suffix<"feature">;
/** The kinds of notification, without the master switch. */
export type PushKind = Exclude<Suffix<"push">, "all">;
export type LimitKey = Suffix<"limit">;

export const SETTING_KEYS = SETTING_DEFS.map((d) => d.key) as SettingKey[];
export const defOf = (k: string): SettingDef | undefined => (SETTING_DEFS as readonly SettingDef[]).find((d) => d.key === k);
export const isSettingKey = (k: unknown): k is SettingKey => typeof k === "string" && !!defOf(k);
export const defaultSettings = (): Settings => Object.fromEntries(SETTING_DEFS.map((d) => [d.key, d.default])) as Settings;
export const labelOfFeature = (f: FeatureKey) => SETTING_DEFS.find((d) => d.key === `feature.${f}`)?.label ?? f;

/** Checks one value against what its setting allows. Used by the API before saving and when reading back. */
export function checkSetting(key: string, value: unknown): { ok: true; value: boolean | number | string } | { ok: false; error: string } {
  const d = defOf(key);
  if (!d) return { ok: false, error: `unknown setting: ${key}` };
  if (d.kind === "bool") return typeof value === "boolean" ? { ok: true, value } : { ok: false, error: `${d.label} must be on or off` };
  if (d.kind === "number") {
    if (typeof value !== "number" || !Number.isInteger(value)) return { ok: false, error: `${d.label} must be a whole number` };
    if (value < d.min || value > d.max) return { ok: false, error: `${d.label} must be between ${d.min} and ${d.max}` };
    return { ok: true, value };
  }
  if (typeof value !== "string") return { ok: false, error: `${d.label} must be text` };
  const text = [...value].filter((c) => c >= " " && c !== "\u007f").join("").trim();
  return text.length > d.max ? { ok: false, error: `${d.label} must be ${d.max} characters or fewer` } : { ok: true, value: text };
}
