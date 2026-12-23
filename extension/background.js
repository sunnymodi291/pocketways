// Runs in the background: the long-weekend badge, the daily check of watched trips, and address-bar search ("pw 25k 4 days beaches").
const PREF = "pw.prefs", WEEKEND = "pw.weekend", WATCH = "pw.watch";
const read = async (k) => { try { return (await browser.storage.local.get(k))[k]; } catch { return undefined; } };
const write = (k, v) => browser.storage.local.set({ [k]: v });

// ---------- toolbar badge: a planned trip if there is one, else the next long weekend ----------
const plannedTrip = async () => { const t = await read(TRIP); return t && t.date && t.p && daysUntil(t.date) > -t.p.days ? t : null; };
const badge = (text, title) => {
  browser.action.setBadgeBackgroundColor({ color: "#1f1f1f" });
  if (browser.action.setBadgeTextColor) browser.action.setBadgeTextColor({ color: "#ffffff" });
  browser.action.setBadgeText({ text }); browser.action.setTitle({ title });
};

async function drawBadge() {
  const trip = await plannedTrip();
  if (trip) { const d = daysUntil(trip.date); return badge(d <= 0 ? "now" : d <= 999 ? String(d) : "", d <= 0 ? `Pocketways: enjoy ${trip.name}` : `Pocketways: ${trip.name} in ${d} ${d === 1 ? "day" : "days"}`); }
  let w = await read(WEEKEND);
  if (w && daysUntil(w.end) < 0) w = null; // that one is over; fetch the next
  if (!w) {
    try { const j = await (await fetch(`${API}/api/plan?weekend=1`)).json(); w = j.weekend || null; if (w) await write(WEEKEND, w); } catch { /* try again at the next check */ }
  }
  if (!w) { browser.action.setBadgeText({ text: "" }); browser.action.setTitle({ title: "Pocketways" }); return; }
  const d = daysUntil(w.start);
  badge(d <= 0 ? "now" : d <= 99 ? String(d) : "", d <= 0 ? `Pocketways: ${w.name} is on now` : `Pocketways: ${w.name} in ${d} ${d === 1 ? "day" : "days"}`);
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

// ---------- reminders for the planned trip: a week before, the day before and on the day ----------
async function remindTrip() {
  const trip = await plannedTrip();
  if (!trip) return;
  const d = daysUntil(trip.date);
  const step = d === 0 ? 0 : d === 1 ? 1 : d > 1 && d <= 7 ? 7 : null;
  if (step === null || (trip.told || []).includes(step)) return;
  const text = step === 0 ? ["Have a great trip!", `${trip.name} starts today.`] : step === 1 ? [`${trip.name} is tomorrow`, "Open Pocketways and finish your packing list."] : [`${d} days to ${trip.name}`, "A good time to check tickets and start packing."];
  note(`${trip.id}-trip`, text[0], text[1], siteUrl(trip.p, trip.id));
  await write(TRIP, { ...trip, told: [...(trip.told || []), step] });
}

async function tick() { await drawBadge(); await remindTrip(); await checkWatches(); }
async function schedule() {
  if (!(await browser.alarms.get("daily"))) browser.alarms.create("daily", { delayInMinutes: 1, periodInMinutes: 1440 });
  if (!(await browser.alarms.get("badge"))) browser.alarms.create("badge", { periodInMinutes: 60 }); // so the day count turns over soon after midnight
  drawBadge();
}
browser.alarms.onAlarm.addListener((a) => { if (a.name === "daily") tick(); else if (a.name === "badge") drawBadge(); });
browser.runtime.onInstalled.addListener(schedule);
browser.runtime.onStartup.addListener(schedule);
// the popup changes the watch list or opens: keep the badge right
browser.storage.onChanged.addListener((c) => { if (c[WEEKEND] || c[TRIP]) drawBadge(); });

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
