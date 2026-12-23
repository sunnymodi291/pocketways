// Shared by the popup and the background script: where the site and its API live, and how a search becomes a link.
const SITE = "https://pocketways.vercel.app";
// Opened from a local web server (development) it uses the local app; inside the extension it uses the live site.
const API = location.protocol.startsWith("http") && location.hostname === "localhost" ? "http://localhost:3100" : SITE;
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
/** The trip being counted down to, and calendar days as "2027-01-14" in local time. */
const TRIP = "pw.trip";
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysUntil = (s) => { const [y, m, d] = s.split("-").map(Number), n = new Date(); return Math.round((new Date(y, m - 1, d) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pretty = (id) => id.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
/** The settings that make a search, with anything missing filled in. */
const settings = (p) => ({ from: p.from || "mumbai", budget: p.budget || 15000, days: p.days || 4, month: p.month || 1, travelers: p.travelers || 1, vibes: p.vibes || [] });
/** The query for the plan API. */
const planQuery = (p, extra) => { p = settings(p); return new URLSearchParams({ from: p.from, budget: p.budget, days: p.days, month: p.month, travelers: p.travelers, vibes: p.vibes.join(","), ...extra }); };
/** The website's own link for these settings: it opens the results with every filter applied, and a place's page when one is given. */
const siteUrl = (p, trip) => {
  p = settings(p);
  const q = new URLSearchParams({ from: p.from, budget: String(p.budget), days: String(p.days), month: String(p.month), travelers: String(p.travelers) });
  if (p.vibes.length) q.set("vibes", p.vibes.join(","));
  if (trip) q.set("trip", trip);
  return SITE + "/#" + q.toString();
};

// ---------- typed searches: "25k 4 days beaches in december from delhi" ----------
const VIBE_WORDS = { beach: "beach", beaches: "beach", sea: "beach", mountain: "mountains", mountains: "mountains", hills: "mountains", hill: "mountains", snow: "snow", heritage: "heritage", history: "heritage", spiritual: "spiritual", temple: "spiritual", adventure: "adventure", party: "party", romantic: "honeymoon", honeymoon: "honeymoon", nature: "nature", wildlife: "wildlife", safari: "wildlife", food: "food", desert: "desert" };
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const CITIES = ["delhi", "mumbai", "bengaluru", "bangalore", "chennai", "kolkata", "hyderabad", "pune", "ahmedabad", "jaipur", "chandigarh", "lucknow", "kochi", "indore", "bhopal", "patna", "guwahati", "nagpur", "bhubaneswar", "surat", "coimbatore", "dehradun", "vizag"];
/** Reads a typed search. Whatever the text does not say comes from `base`. `hit` lists what it understood. */
function parseQuery(text, base) {
  const t = text.toLowerCase(), b = settings(base), p = { ...b, vibes: [] }, hit = [];
  const k = t.match(/(\d+(?:\.\d+)?)\s*k\b/), big = t.match(/\b(\d{4,7})\b/);
  if (k) { p.budget = Math.round(Number(k[1]) * 1000); hit.push("budget"); } else if (big) { p.budget = Number(big[1]); hit.push("budget"); }
  const d = t.match(/(\d+)\s*(?:days?|d|nights?)\b/); if (d) { p.days = Math.max(1, Math.min(15, Number(d[1]))); hit.push("days"); }
  const m = MONTHS.findIndex((x) => new RegExp(`\\b${x}`).test(t)); if (m >= 0) { p.month = m + 1; hit.push("month"); }
  const c = CITIES.find((x) => new RegExp(`\\b${x}\\b`).test(t)); if (c) { p.from = c === "bangalore" ? "bengaluru" : c; hit.push("from"); }
  const ppl = t.match(/(\d+)\s*(?:people|persons?|travell?ers|friends)/); if (ppl) { p.travelers = Math.max(1, Math.min(10, Number(ppl[1]))); hit.push("travelers"); }
  for (const w of t.split(/[^a-z]+/)) { const v = VIBE_WORDS[w]; if (v && !p.vibes.includes(v)) p.vibes.push(v); }
  p.vibes = p.vibes.slice(0, 4); if (p.vibes.length) hit.push("vibes"); else p.vibes = b.vibes;
  p.budget = Math.max(1000, Math.min(1000000, p.budget));
  return { p, hit };
}
/** "Mumbai · ₹25,000 · 4 days · Jan · beach" */
const describe = (p) => `${pretty(p.from)} · ${inr(p.budget)} · ${p.days} ${p.days === 1 ? "day" : "days"} · ${MON[p.month - 1]}${p.travelers > 1 ? ` · ${p.travelers} people` : ""}${p.vibes.length ? " · " + p.vibes.map(pretty).join(", ") : ""}`;
