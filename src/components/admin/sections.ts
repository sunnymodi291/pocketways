export type Key = "overview" | "destinations" | "trending" | "origins" | "vibes" | "changes" | "activity" | "users" | "polls" | "shares" | "reminders" | "splits" | "hubs" | "team" | "analytics" | "journeys" | "retention" | "heatmaps" | "funnels" | "settings" | "notifications" | "audit" | "errors" | "waymate" | "mcp";

/** The address of each admin section: /admin, /admin/destinations, /admin/cities ... */
export const SLUG: Record<Key, string> = {
  overview: "", destinations: "destinations", trending: "trending", origins: "cities", vibes: "vibes", changes: "changes", activity: "activity",
  users: "users", polls: "polls", shares: "shared-links", reminders: "reminders", splits: "splits", hubs: "group-trips", team: "team", analytics: "analytics", journeys: "journeys", retention: "retention", heatmaps: "heatmaps", funnels: "funnels", settings: "settings", notifications: "notifications", audit: "audit-log", errors: "errors", waymate: "waymate", mcp: "mcp",
};
export const hrefOf = (k: Key) => (SLUG[k] ? `/admin/${SLUG[k]}` : "/admin");

/** What an editor may open. Everything else (people's data, the team) is for admins only. */
export const EDITOR_KEYS: Key[] = ["destinations", "trending", "origins", "vibes", "changes"];
export const canOpen = (role: "admin" | "editor", k: Key) => role === "admin" || EDITOR_KEYS.includes(k);

/** The section for a slug such as "cities", or null when there is no such section. "" is the overview. */
export const keyOfSlug = (slug: string): Key | null => (Object.keys(SLUG) as Key[]).find((k) => SLUG[k] === slug) ?? null;

/** The section for a full path such as /admin/polls. */
export const keyOfPath = (path: string): Key => keyOfSlug(path.replace(/^\/admin\/?/, "").split("/")[0] ?? "") ?? "overview";

/** Older links used #polls style addresses. */
export const keyOfHash = (hash: string): Key | null => {
  const h = hash.replace(/^#/, "");
  return (Object.keys(SLUG) as Key[]).find((k) => k === h) ?? null;
};
