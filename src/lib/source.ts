/**
 * Where a visit came from, as one short word. Worked out in the visitor's browser from the page they came from (the
 * referrer) or a `?utm_source=` / `?ref=` in the link. Only this word is ever sent, never the full address.
 */
export const STEPS = ["visit", "trip", "fare", "book", "share", "alert", "remind", "pack", "hub", "hubinvite", "hubvote", "tips", "leave", "install", "push"] as const;
export type Step = (typeof STEPS)[number];
export const STEP_LABEL: Record<Step, string> = { visit: "Visited", trip: "Opened a trip", fare: "Saw a live fare", book: "Clicked Book", share: "Shared a trip link", alert: "Set a fare alert", remind: "Set a trip reminder", pack: "Shared a packing list", hub: "Started a group trip", hubinvite: "Invited friends to a group trip", hubvote: "Voted in a group trip", tips: "Turned on price-drop tips", leave: "Used the leave planner", install: "Installed the app", push: "Turned on notifications" };

const KNOWN: [RegExp, string][] = [
  [/(^|\.)google\./, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)yahoo\./, "yahoo"],
  [/(^|\.)instagram\.com$|^l\.instagram\.com$/, "instagram"],
  [/(^|\.)facebook\.com$|^fb\.com$|^l\.facebook\.com$|^lm\.facebook\.com$/, "facebook"],
  [/(^|\.)whatsapp\.com$|^wa\.me$/, "whatsapp"],
  [/^t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, "twitter"],
  [/(^|\.)youtube\.com$|^youtu\.be$/, "youtube"],
  [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, "linkedin"],
  [/(^|\.)t\.me$|(^|\.)telegram\.org$/, "telegram"],
  [/(^|\.)pinterest\./, "pinterest"],
  [/(^|\.)quora\.com$/, "quora"],
];
export const SOURCE_NAME: Record<string, string> = {
  direct: "Direct or bookmark", google: "Google", bing: "Bing", duckduckgo: "DuckDuckGo", yahoo: "Yahoo", instagram: "Instagram", facebook: "Facebook",
  whatsapp: "WhatsApp", twitter: "X (Twitter)", youtube: "YouTube", reddit: "Reddit", linkedin: "LinkedIn", telegram: "Telegram", pinterest: "Pinterest", quora: "Quora",
};
export const sourceName = (s: string) => SOURCE_NAME[s] ?? s;

export const DEVICES = ["mobile", "tablet", "desktop"] as const;
export type Device = (typeof DEVICES)[number];
export const DEVICE_NAME: Record<string, string> = { mobile: "Mobile", tablet: "Tablet", desktop: "Desktop", unknown: "Not recorded" };
/** The kind of screen, from its width in pixels. Nothing about the browser or the person. */
export const deviceOf = (width: number): Device => (width < 640 ? "mobile" : width < 1024 ? "tablet" : "desktop");

/** Keeps a source to a short, safe word: lower case letters, digits, dot, dash and underscore. */
export const cleanSource = (s: string) => s.toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 30);
export const SOURCE_OK = /^[a-z0-9._-]{1,30}$/;

/**
 * `ref` is the link's own `?utm_source=` or `?ref=` (what you put in a link you share), `referrer` is the address of the
 * page they came from, and `self` is this site's host. Your own tag wins; otherwise a known site gets its name, any other
 * site is its host name, and no referrer (or one of our own pages) is "direct".
 */
export function classify(opts: { ref?: string | null; referrer?: string | null; self: string }): string {
  const tag = cleanSource(opts.ref ?? "");
  if (tag) return tag;
  let host = "";
  try { host = new URL(opts.referrer || "").hostname.toLowerCase().replace(/^www\./, ""); } catch { /* none */ }
  if (!host || host === opts.self.toLowerCase().replace(/^www\./, "")) return "direct";
  for (const [re, name] of KNOWN) if (re.test(host)) return name;
  return cleanSource(host) || "direct";
}
