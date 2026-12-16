// Runs in the background: the long-weekend badge, the daily check of watched trips, and address-bar search ("pw 25k 4 days beaches").
const PREF = "pw.prefs", WEEKEND = "pw.weekend", WATCH = "pw.watch";
const read = async (k) => { try { return (await browser.storage.local.get(k))[k]; } catch { return undefined; } };
const write = (k, v) => browser.storage.local.set({ [k]: v });
const day = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const startOfToday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const daysUntil = (s) => Math.round((day(s) - startOfToday()) / 864e5);

// ---------- long-weekend badge ----------
async function drawBadge() {
  let w = await read(WEEKEND);
  if (w && daysUntil(w.end) < 0) w = null; // that one is over; fetch the next
  if (!w) {
    try { const j = await (await fetch(`${API}/api/plan?weekend=1`)).json(); w = j.weekend || null; if (w) await write(WEEKEND, w); } catch { /* try again at the next check */ }
  }
  if (!w) { browser.action.setBadgeText({ text: "" }); browser.action.setTitle({ title: "Pocketways" }); return; }
  const d = daysUntil(w.start);
  browser.action.setBadgeBackgroundColor({ color: "#f3652f" });
  if (browser.action.setBadgeTextColor) browser.action.setBadgeTextColor({ color: "#ffffff" });
  browser.action.setBadgeText({ text: d <= 0 ? "now" : d <= 99 ? String(d) : "" });
  browser.action.setTitle({ title: d <= 0 ? `Pocketways: ${w.name} is on now` : `Pocketways: ${w.name} in ${d} ${d === 1 ? "day" : "days"}` });
}

// ---------- watched trips ----------
const note = (id, title, message, url) => browser.notifications.create(`pw|${id}|${url}`, { type: "basic", iconUrl: "icons/icon-96.png", title, message });
browser.notifications.onClicked.addListener((id) => { const url = id.split("|").slice(2).join("|"); if (/^https:\/\//.test(url)) browser.tabs.create({ url }); browser.notifications.clear(id); });

async function checkWatches() {
  const list = await read(WATCH);
  if (!Array.isArray(list) || !list.length) return;
  let changed = false;
  for (const w of list) {
    try {
      const r = await fetch(`${API}/api/plan?${planQuery(w.p, { limit: 24 })}`);
      const j = await r.json();
      if (!r.ok || !Array.isArray(j.trips)) continue;
      const city = pretty(w.p.from);
      const t = j.trips.find((x) => x.id === w.id);
      if (t) {
        if (t.pp <= w.pp - Math.max(100, w.pp * 0.02)) note(w.id, `${w.name} got cheaper`, `Now ${inr(t.pp)} per person from ${city}, down from ${inr(w.pp)}.`, siteUrl(w.p, w.id));
        if (t.pp !== w.pp) { w.pp = t.pp; changed = true; }
      }
      const fresh = j.trips.filter((x) => !(w.seen || []).includes(x.id));
      if (fresh.length && (w.seen || []).length) note(w.id + "-new", `New places fit your ${inr(w.p.budget)} budget`, `${fresh.slice(0, 3).map((x) => x.name).join(", ")} now fit ${w.p.days} days from ${city} in ${MON[w.p.month - 1]}.`, siteUrl(w.p));
      const ids = j.trips.map((x) => x.id);
      if (fresh.length || ids.length !== (w.seen || []).length) { w.seen = ids; changed = true; }
    } catch { /* offline: try again tomorrow */ }
  }
  if (changed) await write(WATCH, list);
}

async function tick() { await drawBadge(); await checkWatches(); }
async function schedule() {
  if (!(await browser.alarms.get("daily"))) browser.alarms.create("daily", { delayInMinutes: 1, periodInMinutes: 1440 });
  drawBadge();
}
browser.alarms.onAlarm.addListener((a) => { if (a.name === "daily") tick(); });
browser.runtime.onInstalled.addListener(schedule);
browser.runtime.onStartup.addListener(schedule);
// the popup changes the watch list or opens: keep the badge right
browser.storage.onChanged.addListener((c) => { if (c[WEEKEND]) drawBadge(); });

// ---------- address-bar search ----------
/** Fills what the text does not say from the last search in the popup. */
async function parse(text) {
  const saved = (await read(PREF)) || {};
  const { p } = parseQuery(text, { ...saved, vibes: [] });
  return p;
}
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
browser.omnibox.setDefaultSuggestion({ description: "Find trips: type a budget, days, month and mood, like 25k 4 days beaches" });
browser.omnibox.onInputChanged.addListener(async (text, suggest) => {
  if (!text.trim()) return;
  const p = await parse(text);
  suggest([{ content: text, description: esc(`Show trips: ${describe(p)}`) }]);
});
browser.omnibox.onInputEntered.addListener(async (text, disposition) => {
  const url = siteUrl(await parse(text));
  if (disposition === "currentTab") browser.tabs.update({ url });
  else browser.tabs.create({ url, active: disposition !== "newBackgroundTab" });
});
