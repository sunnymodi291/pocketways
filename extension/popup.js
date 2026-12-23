// Pocketways in a popup: a trip search (same engine as the website) and Waymate, the trip assistant.
// Both talk to the public Pocketways API, so the same limits apply as on the site.
const KEY = "waymate.chat", PREF = "pw.prefs", LAST = "pw.last", SAVED = "pw.saved", WATCH = "pw.watch", WEEKEND = "pw.weekend";
const $ = (id) => document.getElementById(id);
const store = typeof browser !== "undefined" && browser.storage ? browser.storage.local : null;
const get = async (k) => { try { return store ? (await store.get(k))[k] : JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const put = (k, v) => { if (store) store.set({ [k]: v }); else localStorage.setItem(k, JSON.stringify(v)); };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
/** the link to the site for a search (the current form unless given another) and, optionally, one place */
const link = (trip, p) => siteUrl(p || prefs, trip);
let max = 15;
const setLeft = (n, m) => {
  const p = $("left"); if (typeof m === "number") max = m;
  if (typeof n !== "number") { p.textContent = max + " questions an hour"; p.className = "pill"; return; }
  p.textContent = n === 0 ? "None left this hour" : `${n}/${max} left this hour`;
  p.className = "pill" + (n === 0 ? " none" : n <= 3 ? " low" : "");
};
const AV = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5.6V3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="2.5" r="1.4" fill="currentColor"/><rect x="1.4" y="10.6" width="2.2" height="4.6" rx="1.1" fill="currentColor"/><rect x="20.4" y="10.6" width="2.2" height="4.6" rx="1.1" fill="currentColor"/><rect x="4.2" y="5.6" width="15.6" height="14" rx="5" fill="currentColor"/><rect x="7.6" y="9.6" width="2.8" height="3.8" rx="1.4" fill="#d9511d"/><rect x="13.6" y="9.6" width="2.8" height="3.8" rx="1.4" fill="#d9511d"/><path d="M9.4 16.4c.8.6 1.6.9 2.6.9s1.8-.3 2.6-.9" stroke="#d9511d" stroke-width="1.5" stroke-linecap="round"/></svg>';
/** Builds an inline icon from our own fixed SVG strings, by parsing, never by setting markup text on the page. */
const svgNode = (markup) => document.importNode(new DOMParser().parseFromString(markup.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '), "image/svg+xml").documentElement, true);
const avatar = () => { const a = el("span", "av"); a.append(svgNode(AV)); return a; };
const ICON = {
  // arrows are drawn, never typed: typed ones sit off-centre and differ from system to system
  out: '<svg class="ar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  left: '<svg class="ar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  right: '<svg class="ar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/></svg>',
  retry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></svg>',
};

// ---------- tabs ----------
const TABS = ["trips", "saved", "chat"];
let tabNow = null;
/** The sliding highlight sits behind the selected tab. */
function moveInd(name, animate) {
  const b = $("t-" + name), ind = $("ind");
  ind.style.transition = animate ? "" : "none";
  ind.style.width = b.offsetWidth + "px"; ind.style.transform = `translateX(${b.offsetLeft}px)`;
  if (!animate) { void ind.offsetWidth; ind.style.transition = ""; }
}
function tab(name) {
  const from = tabNow, dir = from == null ? 0 : TABS.indexOf(name) > TABS.indexOf(from) ? 1 : -1;
  for (const t of TABS) { const p = $("p-" + t); p.hidden = t !== name; $("t-" + t).setAttribute("aria-selected", String(t === name)); p.classList.remove("in-l", "in-r"); }
  moveInd(name, from != null);
  if (from != null && from !== name) { const p = $("p-" + name); void p.offsetWidth; p.classList.add(dir > 0 ? "in-r" : "in-l"); }
  tabNow = name;
  document.body.classList.toggle("chat", name === "chat");
  if (name === "trips") placeInds(false); // results that arrived while another tab was open could not be measured then
  if (name === "saved") drawSaved();
  if (name === "chat") { left(); render(); $("q").focus(); }
  put(PREF, { ...prefs, tab: name }); prefs.tab = name;
}
$("t-trips").onclick = () => tab("trips");
$("t-saved").onclick = () => tab("saved");
$("t-chat").onclick = () => tab("chat");

// ---------- trip search ----------
let prefs = { from: "mumbai", budget: 15000, days: 4, month: ((new Date().getMonth() + 1) % 12) + 1, vibes: [], travelers: 1, sort: "best", maxHrs: 0, tab: "trips" };
// Defaults, so the form is complete even before (or without) the list from the server.
let meta = {
  origins: [["delhi","Delhi"],["mumbai","Mumbai"],["bengaluru","Bengaluru"],["chennai","Chennai"],["kolkata","Kolkata"],["hyderabad","Hyderabad"],["pune","Pune"],["ahmedabad","Ahmedabad"],["jaipur","Jaipur"],["chandigarh","Chandigarh"],["lucknow","Lucknow"],["kochi","Kochi"],["indore","Indore"],["bhopal","Bhopal"],["patna","Patna"],["guwahati","Guwahati"],["nagpur","Nagpur"],["bhubaneswar","Bhubaneswar"],["surat","Surat"],["coimbatore","Coimbatore"],["dehradun","Dehradun"],["vizag","Visakhapatnam"]].map(([id, name]) => ({ id, name })),
  vibes: [["beach","Beach"],["mountains","Mountains"],["snow","Snow"],["heritage","Heritage"],["spiritual","Spiritual"],["adventure","Adventure"],["party","Party"],["honeymoon","Romantic"],["nature","Nature"],["wildlife","Wildlife"],["food","Food"],["desert","Desert"]].map(([id, label]) => ({ id, label })),
};
const QUICK = [5000, 10000, 15000, 25000, 50000];
const drawQuick = () => { const q = $("quick"); q.replaceChildren(); for (const n of QUICK) { const b = el("button", "", "₹" + (n / 1000) + "k"); b.type = "button"; b.setAttribute("aria-pressed", String(Number($("budget").value) === n)); b.onclick = () => { $("budget").value = n; drawQuick(); }; q.append(b); } };
$("budget").oninput = drawQuick;
const bump = (d) => { $("days").value = Math.max(1, Math.min(15, (Number($("days").value) || 4) + d)); };
$("dm").onclick = () => bump(-1); $("dp").onclick = () => bump(1);
const bumpT = (d) => { $("tr").value = Math.max(1, Math.min(10, (Number($("tr").value) || 1) + d)); };
$("tm").onclick = () => bumpT(-1); $("tp").onclick = () => bumpT(1);
const view = (v) => { prefs.view = v; put(PREF, prefs); $("formView").hidden = v !== "form"; $("goBar").hidden = v !== "form"; $("resView").hidden = v !== "res"; if (v === "res") placeInds(false); };
$("edit").onclick = () => view("form");
const showErr = (m) => { const e = $("err"); e.textContent = m || ""; e.hidden = !m; };

function pills(box, items, on, multi) {
  box.replaceChildren();
  for (const it of items) {
    const b = el("button", "", it.label); b.type = "button"; b.setAttribute("aria-pressed", String(on(it.id)));
    b.onclick = () => { it.toggle(); for (const x of box.children) x.setAttribute("aria-pressed", "false"); pills(box, items, on, multi); };
    box.append(b);
  }
}
const drawMonths = () => pills($("months"), MON.map((m, i) => ({ id: i + 1, label: m, toggle: () => { prefs.month = i + 1; } })), (id) => id === prefs.month);
const drawVibes = () => pills($("vibes"), meta.vibes.map((v) => ({ id: v.id, label: v.label, toggle: () => { const s = new Set(prefs.vibes); s.has(v.id) ? s.delete(v.id) : s.add(v.id); prefs.vibes = [...s].slice(-4); } })), (id) => prefs.vibes.includes(id));

function drawFrom() {
  const list = $("fromList"); list.replaceChildren();
  $("fromName").textContent = (meta.origins.find((o) => o.id === prefs.from) || { name: pretty(prefs.from) }).name;
  for (const o of meta.origins) {
    const li = el("li", "", o.name); li.setAttribute("role", "option"); li.setAttribute("aria-selected", String(o.id === prefs.from));
    li.onclick = () => { prefs.from = o.id; closeFrom(); drawFrom(); };
    list.append(li);
  }
}
const closeFrom = () => { $("fromList").hidden = true; $("from").setAttribute("aria-expanded", "false"); };
$("from").onclick = (e) => { e.stopPropagation(); const open = $("fromList").hidden; $("fromList").hidden = !open; $("from").setAttribute("aria-expanded", String(open)); };
document.addEventListener("click", closeFrom);

// ---------- saved places and watched trips ----------
let saved = [], watched = [], cur = null, shown = 8, weekend = null;
const pOf = (p) => ({ from: p.from, budget: p.budget, days: p.days, month: p.month, travelers: p.travelers || 1, vibes: p.vibes || [] });
const isSaved = (id) => saved.some((x) => x.id === id), isWatched = (id) => watched.some((x) => x.id === id);
let toastT = 0;
/** A short message at the bottom. With a button (Undo), a line runs down to show how long it stays. */
const toast = (m, label, fn) => {
  let t = $("toast"); if (!t) { t = el("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  const ic = el("span", "ti"); ic.append(svgNode(ICON.check));
  t.replaceChildren(ic, el("span", "tm", m));
  if (label) { const b = el("button", "", label); b.type = "button"; b.prepend(svgNode(ICON.retry)); b.onclick = () => { t.hidden = true; fn(); }; t.append(b, el("i", "time-left")); }
  t.className = label ? "undo" : ""; t.hidden = true; void t.offsetWidth; t.hidden = false; // restart the entrance
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, label ? 6000 : 2600); // longer when there is something to press
};
const countSaved = () => { const n = $("savedN"); n.textContent = String(saved.length); n.hidden = !saved.length; };
function toggleSave(t, p) {
  if (isSaved(t.id)) saved = saved.filter((x) => x.id !== t.id);
  else saved.unshift({ id: t.id, name: t.name, icon: t.icon, state: t.state, pp: t.pp || t.total, total: t.total, travel: t.travel, hrs: t.hrs, season: t.season, p: pOf(p) });
  put(SAVED, saved); countSaved();
}
function toggleWatch(t, p, seen) {
  if (isWatched(t.id)) { watched = watched.filter((x) => x.id !== t.id); toast(`Stopped watching ${t.name}.`); }
  else { watched.push({ id: t.id, name: t.name, pp: t.pp || t.total, p: pOf(p), seen: seen || [] }); toast(`Watching ${t.name}. We'll check daily and tell you if it gets cheaper.`); }
  put(WATCH, watched);
}
const shareText = (t, p) => `${t.name} from ${(meta.origins.find((o) => o.id === p.from) || { name: pretty(p.from) }).name}: about ${inr(t.pp || t.total)} per person for ${p.days} days in ${MON[p.month - 1]}. ${link(t.id, p)}`;
const tbtn = (svg, label, on, fn) => { const b = el("button"); b.type = "button"; b.dataset.tip = label; b.setAttribute("aria-label", label); if (on != null) b.setAttribute("aria-pressed", String(on)); b.append(svgNode(svg)); b.onclick = (e) => { e.preventDefault(); fn(b); }; return b; };

const MODE = {
  flight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg>',
  train: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l2-4M15 21l-2-4"/></svg>',
  bus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="13" rx="2"/><path d="M4 11h16M7 20v-3M17 20v-3"/></svg>',
  car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 16v-5l2-5h10l2 5v5M3 16h18M7 19v-3M17 19v-3"/></svg>',
  route: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6"/></svg>',
};
const modeIcon = (m) => MODE[/flight|plane|air/.test(m) ? "flight" : /train|rail/.test(m) ? "train" : /bus/.test(m) ? "bus" : /car|cab|drive|road/.test(m) ? "car" : "route"];

/** The place's icon, the same one the website shows (drawn from the Lucide shapes in place-icons.js, built node by node). */
function placeIcon(name) {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
  for (const [tag, attrs] of PLACE_ICONS[name] || PLACE_ICONS["map-pin"]) { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); svg.append(n); }
  return svg;
}
/** One result card, used by the search results and the saved list. `p` is the search it came from. */
function tripCard(t, p, i, onChange) {
  const c = el("div", "pc"), n = p.travelers || 1;
  const av = el("span", "pav"); av.append(placeIcon(t.icon || PLACE_OF[t.id]));
  const a = el("a", "tl", t.name); a.href = link(t.id, p); a.target = "_blank"; a.rel = "noopener";
  const main = el("div", "pmain"); main.append(a, el("span", "st", t.state));
  const price = el("div", "price"); price.append(el("b", "", inr(t.pp || t.total)), el("small", "", n > 1 ? `per person · ${inr(t.total)} for ${n}` : "per person"));
  const chips = el("div", "chips2");
  const [time, mode] = (t.travel || "").split(" by ");
  if (mode) { const m = el("span", "chip"); m.append(svgNode(modeIcon(mode)), document.createTextNode(`${time} by ${mode}`)); chips.append(m); }
  chips.append(el("span", "chip " + (t.season === "peak" ? "pk" : t.season === "off" ? "off" : ""), t.season === "peak" ? "Best time" : t.season === "off" ? "Off-season" : "Good time"));
  if (i === 1 && prefs.sort === "best" && !onChange) chips.append(el("span", "chip top", "Top pick"));
  const acts = el("div", "tact");
  const sv = tbtn(ICON.star, isSaved(t.id) ? "Remove from saved" : "Save this place", isSaved(t.id), (b) => { toggleSave(t, p); b.setAttribute("aria-pressed", String(isSaved(t.id))); b.dataset.tip = isSaved(t.id) ? "Remove from saved" : "Save this place"; b.lastChild.textContent = isSaved(t.id) ? "Saved" : "Save"; if (onChange) onChange(); });
  sv.append(el("span", "", isSaved(t.id) ? "Saved" : "Save"));
  const wt = tbtn(ICON.bell, isWatched(t.id) ? "Stop watching" : "Tell me if it gets cheaper", isWatched(t.id), (b) => { toggleWatch(t, p, cur && cur.j.trips.map((x) => x.id)); b.setAttribute("aria-pressed", String(isWatched(t.id))); b.dataset.tip = isWatched(t.id) ? "Stop watching" : "Tell me if it gets cheaper"; b.lastChild.textContent = isWatched(t.id) ? "Watching" : "Watch"; });
  wt.append(el("span", "", isWatched(t.id) ? "Watching" : "Watch"));
  const wa = tbtn(ICON.chat, "Share on WhatsApp", null, () => { window.open("https://wa.me/?text=" + encodeURIComponent(shareText(t, p)), "_blank", "noopener"); }); wa.classList.add("ic", "wa");
  const cp = tbtn(ICON.link, "Copy link to share", null, async (b) => { try { await navigator.clipboard.writeText(shareText(t, p)); b.replaceChildren(svgNode(ICON.check)); toast("Link copied"); setTimeout(() => b.replaceChildren(svgNode(ICON.link)), 1400); } catch { toast("Copy was blocked. Open the place and copy its address."); } }); cp.classList.add("ic");
  acts.append(sv, wt, goingButton(t, p), el("span", "gap"), wa, cp);
  c.append(av, main, price, chips, acts);
  return c;
}

/** A segmented control that keeps its buttons and slides one highlight behind the chosen option. */
const seg = (box, label, items, on, pick) => {
  if (!box.firstChild) {
    box.dataset.l = label;
    const wrap = el("div", "segc"); wrap.append(el("span", "sind"));
    for (const [v, text] of items) { const b = el("button", "", text); b.type = "button"; b.dataset.v = String(v); b.onclick = () => { pick(v); put(PREF, prefs); drawList(true); }; wrap.append(b); }
    box.append(wrap);
  }
  for (const [v] of items) box.querySelector(`button[data-v="${v}"]`).setAttribute("aria-pressed", String(on(v)));
};
/** Moves each highlight to its chosen button. Done when the results are on screen, since hidden things have no size. */
function placeInds(animate) {
  for (const w of document.querySelectorAll(".segc")) {
    const b = w.querySelector('button[aria-pressed="true"]'), ind = w.querySelector(".sind");
    if (!b || !b.offsetWidth) continue;
    const first = !ind.dataset.ready;
    ind.style.transition = first || !animate ? "none" : "";
    ind.style.width = b.offsetWidth + "px"; ind.style.transform = `translateX(${b.offsetLeft - 3}px)`;
    if (first || !animate) { void ind.offsetWidth; ind.style.transition = ""; ind.dataset.ready = "1"; }
  }
}
/** Sorted and filtered view of the places found. */
const ranked = () => {
  const l = cur.j.trips.filter((t) => !prefs.maxHrs || !t.hrs || t.hrs <= prefs.maxHrs);
  if (prefs.sort === "cheap") l.sort((a, b) => (a.pp || a.total) - (b.pp || b.total));
  else if (prefs.sort === "near") l.sort((a, b) => (a.hrs || 99) - (b.hrs || 99));
  return l;
};
function drawList(animate) {
  const j = cur.j, p = cur.p;
  seg($("sort"), "Sort", [["best", "Best match"], ["cheap", "Cheapest"], ["near", "Closest"]], (v) => prefs.sort === v, (v) => { prefs.sort = v; shown = 8; });
  seg($("maxh"), "Travel", [[0, "Any"], [6, "≤ 6h"], [12, "≤ 12h"], [24, "≤ 24h"]], (v) => prefs.maxHrs === v, (v) => { prefs.maxHrs = v; shown = 8; });
  placeInds(animate);
  const out = $("out"); out.replaceChildren();
  if (animate) { out.classList.remove("swap"); void out.offsetWidth; out.classList.add("swap"); }
  const list = ranked();
  if (!j.trips.length) out.append(el("div", "note", `Nothing fits ${inr(p.budget)} for ${p.days} days in ${MON[p.month - 1]}. Try a higher budget, more days or another month, or ask Waymate.`));
  else if (!list.length) out.append(el("div", "note", `None of these are within ${prefs.maxHrs} hours. Pick a longer time above.`));
  else {
    list.slice(0, shown).forEach((t, i) => out.append(tripCard(t, p, i + 1)));
    if (list.length > shown) { const m = el("button", "more", `Show ${Math.min(8, list.length - shown)} more`); m.type = "button"; m.onclick = () => { shown += 8; drawList(); }; out.append(m); }
    const more = el("a", "more", `See all ${j.count} places, maps and full costs`); more.append(svgNode(ICON.out)); more.href = link(null, p); more.target = "_blank"; more.rel = "noopener"; out.append(more);
  }
}
/** Draws the result list for the settings in `prefs`; used after a search and when the popup is opened again. */
function showResults(j) {
  const p = pOf(prefs); cur = { j, p }; shown = 8;
  const city = (meta.origins.find((o) => o.id === p.from) || { name: pretty(p.from) }).name;
  const vibes = p.vibes.map((v) => (meta.vibes.find((x) => x.id === v) || { label: v }).label);
  const sum = $("sumtxt"); sum.replaceChildren();
  const chips = el("span", "sch");
  const mood = vibes.length ? [vibes.length > 1 ? `${vibes[0]} +${vibes.length - 1}` : vibes[0]] : [];
  for (const x of [inr(p.budget), `${p.days} ${p.days === 1 ? "day" : "days"}`, MON[p.month - 1], ...(p.travelers > 1 ? [`${p.travelers} people`] : []), ...(mood.length ? mood : ["Any mood"])]) chips.append(el("i", "", x));
  if (vibes.length > 1) { const m = chips.lastChild; m.dataset.tip = vibes.join(", "); m.tabIndex = 0; m.classList.add("hastip"); } // the full list, on the mood chip only
  sum.append(el("b", "", `From ${city}`), chips);
  drawList();
  $("site").href = link();
}

function drawSaved() {
  const out = $("savedOut"); out.replaceChildren();
  if (!saved.length) {
    const e = el("div", "empty"), ic = el("span", "eic"); ic.append(svgNode(ICON.star));
    const go = el("button", "", "Find trips"); go.type = "button"; go.onclick = () => tab("trips");
    e.append(ic, el("b", "", "Nothing saved yet"), el("p", "", "Tap the star on a place to keep it here, and the bell to hear when it gets cheaper."), go);
    out.append(e); return;
  }
  const w = watched.length;
  out.append(el("p", "hint" + (w ? " on" : ""), w ? `Watching ${w} ${w === 1 ? "trip" : "trips"}. We check once a day and notify you if the price drops.` : "Tap the bell on a place to be told when it gets cheaper."));
  const grid = el("div"); grid.id = "out";
  saved.forEach((t, i) => grid.append(tripCard(t, t.p, i + 1, () => drawSaved())));
  out.append(grid);
}

// ---------- the next long weekend ----------
const dparse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const dshort = (d) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
function drawWeekend(w) {
  const box = $("wk"); weekend = w;
  if (!w || trip) { box.hidden = true; return; } // a planned trip has that spot
  const a = dparse(w.start), b = dparse(w.end), n = new Date(), t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const d = Math.round((a - t0) / 864e5);
  if (Math.round((b - t0) / 864e5) < 0) { box.hidden = true; return; }
  const dm = (x) => `${x.getDate()} ${MON[x.getMonth()]}`;
  const name = w.name.replace(" long weekend", " weekend"); // the longer form is cut off beside the button
  $("wkT").textContent = (d <= 0 ? `${name} is on now` : `${name} in ${d} ${d === 1 ? "day" : "days"}`);
  $("wkS").textContent = `${dm(a)} to ${dm(b)} · ${w.days} days · ${w.leave.length ? `${w.leave.length} leave ${w.leave.length === 1 ? "day" : "days"}` : "no leave"}`;
  box.title = `${w.name}: ${dshort(a)} to ${dshort(b)}`;
  box.hidden = false;
  $("wkGo").onclick = () => {
    prefs.days = w.days; prefs.month = a.getMonth() + 1;
    $("days").value = prefs.days; drawMonths(); $("tf").requestSubmit();
  };
}

// ---------- quick search: type the trip in a few words ----------
const EXAMPLES = ["25k 4 days beaches", "Delhi 10k mountains dec", "2 people 50k wildlife"];
const refreshForm = () => { $("budget").value = prefs.budget; $("days").value = prefs.days; $("tr").value = prefs.travelers || 1; drawMonths(); drawFrom(); drawVibes(); drawQuick(); };
function qsPreview() {
  const v = $("qs").value.trim(), pv = $("qsPrev"), go = $("qsGo");
  const set = (text, cls, r) => { pv.replaceChildren(...(Array.isArray(text) ? text : [document.createTextNode(text)])); pv.className = "qsprev" + cls; pv.hidden = false; go.disabled = !r; return r; };
  if (!v) { pv.hidden = true; go.disabled = true; return null; } // nothing typed: no hint line, the placeholder and the examples say it
  const r = parseQuery(v, prefs);
  if (!r.hit.length) return set("Try a budget, days, month or mood, like 25k 4 days beaches.", " warn", null);
  // what the text said is highlighted; the rest is what the form already has
  const p = r.p, said = (k) => r.hit.includes(k);
  const parts = [["from", pretty(p.from)], ["budget", inr(p.budget)], ["days", `${p.days} ${p.days === 1 ? "day" : "days"}`], ["month", MON[p.month - 1]]];
  if (p.travelers > 1 || said("travelers")) parts.push(["travelers", `${p.travelers} ${p.travelers === 1 ? "person" : "people"}`]);
  if (p.vibes.length) parts.push(["vibes", p.vibes.map(pretty).join(", ")]);
  const chips = parts.map(([k, t]) => { const c = el("i", said(k) ? "on" : "", t); if (!said(k)) c.title = "Not in your text, so kept from the form"; return c; });
  return set(chips, " ok", r);
}
function qsRun(text) {
  if (text != null) $("qs").value = text;
  const r = qsPreview(); if (!r) return;
  prefs = { ...prefs, ...r.p }; refreshForm(); $("tf").requestSubmit();
}
$("qs").oninput = qsPreview; qsPreview();
$("qs").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); qsRun(); } };
$("qsGo").onclick = () => qsRun();
for (const x of EXAMPLES) { const b = el("button", "", x); b.type = "button"; b.onclick = () => qsRun(x); $("qsEx").append(b); }

// ---------- rating prompt ----------
// Shown once, over the popup, after a few searches that found something. The count stays on this device.
const RATE = "pw.rate", RATE_AFTER = 3, RATE_WAIT = 2500; // the wait lets the results be seen first
let rateT = 0;
async function countForRating() {
  const r = (await get(RATE)) || {};
  if (r.asked) return;
  const n = (r.n || 0) + 1;
  put(RATE, { n });
  if (n < RATE_AFTER) return;
  clearTimeout(rateT);
  rateT = setTimeout(() => { $("rate").showModal(); $("rate").tabIndex = -1; $("rate").focus(); confetti(); put(RATE, { n, asked: true }); }, RATE_WAIT);
}
/** One burst of paper from behind the stars; the pieces remove themselves. */
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colours = ["#f3652f", "#ffb53e", "#5fd08a", "#4aa8ff", "#ff6fa8", "#fff3ec"];
  for (let i = 0; i < 70; i++) {
    const bit = el("i"), turn = Math.random() * Math.PI * 2, far = 70 + Math.random() * 190;
    bit.style.background = colours[i % colours.length];
    bit.style.setProperty("--x", Math.cos(turn) * far + "px");
    bit.style.setProperty("--y", Math.sin(turn) * far - 60 + "px");
    bit.style.setProperty("--r", Math.random() * 720 - 360 + "deg");
    bit.style.animationDelay = 0.15 + Math.random() * 0.15 + "s";
    bit.onanimationend = () => bit.remove();
    $("confetti").append(bit);
  }
}
for (const id of ["rateYes", "rateNo"]) $(id).addEventListener("click", () => $("rate").close());

// someone who goes to rate from the footer is not asked again
$("rateLink").addEventListener("click", () => { clearTimeout(rateT); put(RATE, { asked: true }); });

/** Takes the typed numbers into the settings, kept within what the search accepts. */
function readForm() {
  prefs.budget = Math.max(1000, Math.min(1000000, Number($("budget").value) || 15000));
  prefs.days = Math.max(1, Math.min(15, Math.round(Number($("days").value)) || 4));
  prefs.travelers = Math.max(1, Math.min(10, Math.round(Number($("tr").value)) || 1));
  $("budget").value = prefs.budget; $("days").value = prefs.days; $("tr").value = prefs.travelers; drawQuick();
}

$("tf").onsubmit = async (e) => {
  e.preventDefault();
  readForm(); put(PREF, prefs); showErr("");
  const go = $("go"); go.disabled = true; go.textContent = "Searching…";
  try {
    const q = planQuery(prefs, { limit: 24 });
    const r = await fetch(`${API}/api/plan?${q}`);
    const j = await r.json().catch(() => ({}));
    if (r.status === 404) return showErr("The trip search isn't live on Pocketways yet. Please try again after the next site update, or use Ask Waymate.");
    if (!r.ok || !Array.isArray(j.trips)) return showErr(j.error || "The search didn't work this time. Please try again.");
    showResults(j); put(LAST, { j, p: pOf(prefs) });
    if (j.trips.length) countForRating();
    view("res"); $("resView").scrollTop = 0;
  } catch { showErr("No connection. Check your internet and try again."); }
  finally { go.disabled = false; go.textContent = "Find trips"; }
};

// ---------- Waymate ----------
const STARTERS = ["Where can I go for 3 days under ₹10k?", "Is Goa good in July?", "Plan 4 days in Manali"];
const FOLLOW = ["Make it cheaper", "Best month to go?", "Plan it day by day"];
let msgs = [];       // {role: "user" | "assistant", text, at, places?, links?, error?}
let busy = false;
const save = () => put(KEY, msgs.filter((m) => !m.error).slice(-20));
const scroll = () => { const l = $("log"); l.scrollTop = l.scrollHeight; };
const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dayKey = (t) => new Date(t).toDateString();
const dayLabel = (t) => { const d = new Date(t), n = new Date(); if (dayKey(t) === n.toDateString()) return "Today"; n.setDate(n.getDate() - 1); return dayKey(t) === n.toDateString() ? "Yesterday" : d.toLocaleDateString([], { day: "numeric", month: "short" }); };
const iconBtn = (svg, label, fn) => { const b = el("button"); b.type = "button"; b.title = label; b.setAttribute("aria-label", label); b.append(svgNode(svg)); b.onclick = () => fn(b); return b; };

function row(m, i) {
  if (m.role === "user") {
    const r = el("div", "r me"); r.append(el("div", "m", m.text)); if (m.at) r.append(el("span", "time", hhmm(m.at))); return r;
  }
  const r = el("div", "r bot" + (m.error ? " err" : "")), col = el("div", "col"), b = el("div", "m", m.text);
  if ((m.places && m.places.length) || (m.links && m.links.length)) {
    const c = el("div", "chips");
    for (const l of m.links || []) { const a = el("a", l.sponsored ? "fare" : "", l.label); a.href = l.href; a.target = "_blank"; a.rel = l.sponsored ? "noopener sponsored" : "noopener"; c.append(a); }
    for (const id of m.places || []) { const a = el("a", "", "📍 " + pretty(id)); a.href = link(id); a.target = "_blank"; a.rel = "noopener"; c.append(a); }
    b.append(c);
  }
  col.append(b);
  if (!m.error) {
    const acts = el("div", "acts");
    acts.append(iconBtn(ICON.copy, "Copy answer", async (btn) => { try { await navigator.clipboard.writeText(m.text); btn.replaceChildren(svgNode(ICON.check)); setTimeout(() => { btn.replaceChildren(svgNode(ICON.copy)); }, 1400); } catch { /* clipboard blocked */ } }));
    if (i === msgs.length - 1) acts.append(iconBtn(ICON.retry, "Ask again", () => retry()));
    col.append(acts);
  } else {
    const t = el("button", "", "Try again"); t.type = "button"; t.className = "again"; t.onclick = () => retry(); col.append(t);
  }
  r.append(avatar(), col); return r;
}

function suggestions(kind, list) {
  const d = el("div", "sug " + kind); d.setAttribute("aria-label", kind === "start" ? "Suggested questions" : "Quick follow-ups");
  for (const x of list) { const b = el("button", "", x); b.type = "button"; b.onclick = () => ask(x); d.append(b); }
  return d;
}

/** Send only works with something worth sending, and not while an answer is on its way. */
const syncSend = () => { $("send").disabled = busy || $("q").value.trim().length < 2; };

function render() {
  const log = $("log"); log.replaceChildren();
  const hi = el("div", "r bot"), hc = el("div", "col");
  hc.append(el("div", "m", "Hi, I'm Waymate! I can help you pick a place, the best month and roughly what it costs. Where are you thinking of going?"));
  hi.append(avatar(), hc); log.append(hi);
  if (!msgs.length) log.append(suggestions("start", STARTERS));
  msgs.forEach((m, i) => {
    if (m.at && (i === 0 || !msgs[i - 1].at || dayKey(m.at) !== dayKey(msgs[i - 1].at))) log.append(el("div", "day", dayLabel(m.at)));
    log.append(row(m, i));
  });
  const last = msgs[msgs.length - 1];
  if (busy) { const d = el("div", "r bot"), c = el("div", "col"), m = el("div", "m"), dots = el("span", "dots"); dots.append(el("i"), el("i"), el("i")); m.append(dots); c.append(m); d.append(avatar(), c); log.append(d); }
  else if (last && last.role === "assistant" && !last.error) log.append(suggestions("follow", FOLLOW));
  $("clear").hidden = msgs.length === 0;
  syncSend();
  $("status").textContent = busy ? "typing…" : "Online · trip assistant";
  $("dot").className = "dot" + (busy ? " busy" : "");
  scroll();
}

async function left() {
  try { const j = await (await fetch(API + "/api/chat")).json(); setLeft(j.left, j.max); } catch { setLeft(); }
}

async function ask(text, again) {
  text = text.trim().slice(0, 300);
  if (!text || busy) return;
  if (!again) msgs.push({ role: "user", text, at: Date.now() });
  busy = true; $("q").value = ""; render();
  try {
    const body = { messages: msgs.filter((m) => !m.error).slice(-8).map((m) => ({ role: m.role, text: m.text })) };
    const r = await fetch(API + "/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) setLeft(0);
    if (!r.ok || !j.reply) msgs.push({ role: "assistant", text: j.error || "Waymate could not answer just now. Please try again.", error: true, at: Date.now() });
    else { msgs.push({ role: "assistant", text: j.reply, places: j.places, links: (j.links || []).filter((l) => /^https:\/\//.test(l.href)), at: Date.now() }); setLeft(j.left, 15); }
  } catch {
    msgs.push({ role: "assistant", text: "No connection. Check your internet and try again.", error: true, at: Date.now() });
  }
  busy = false; save(); render(); $("q").focus();
}

/** Asks the last question again: drops the answer (or the error) and sends the question once more. */
function retry() {
  if (busy) return;
  while (msgs.length && msgs[msgs.length - 1].role === "assistant") msgs.pop();
  const q = msgs[msgs.length - 1]; if (q && q.role === "user") ask(q.text, true);
}

async function init() {
  document.querySelectorAll("#rate [data-ic]").forEach((e) => { e.append(placeIcon(e.dataset.ic)); });
  document.querySelectorAll("[data-av]").forEach((a) => { a.replaceChildren(svgNode(AV)); });
  $("form").onsubmit = (e) => { e.preventDefault(); ask($("q").value); };
  $("q").oninput = syncSend;
  $("clear").onclick = () => { msgs = []; save(); render(); $("q").focus(); };
  const [pf, chat, last, sv, wt, wk, tr] = await Promise.all([get(PREF), get(KEY), get(LAST), get(SAVED), get(WATCH), get(WEEKEND), get(TRIP)]);
  if (pf && typeof pf === "object") prefs = { ...prefs, ...pf };
  if (Array.isArray(sv)) saved = sv; if (Array.isArray(wt)) watched = wt; countSaved();
  if (Array.isArray(chat)) msgs = chat;
  $("budget").value = prefs.budget; $("days").value = prefs.days; $("tr").value = prefs.travelers || 1;
  drawMonths(); drawFrom(); drawVibes(); drawQuick(); weekend = wk; initTrip(tr);
  // reopening the popup brings back the results you were looking at, for the settings that produced them
  if (prefs.view === "res" && last && last.j && Array.isArray(last.j.trips) && last.p) {
    prefs = { ...prefs, ...last.p };
    $("budget").value = prefs.budget; $("days").value = prefs.days; $("tr").value = prefs.travelers || 1; drawMonths(); drawFrom(); drawVibes(); drawQuick();
    showResults(last.j); view("res");
  }
  tab(prefs.tab === "chat" || prefs.tab === "saved" ? prefs.tab : "trips");
  // the background script keeps the long-weekend data fresh; fetch it here when it has not yet
  if (!wk) try { const j = await (await fetch(`${API}/api/plan?weekend=1`)).json(); if (j.weekend) { put(WEEKEND, j.weekend); drawWeekend(j.weekend); } } catch { /* optional */ }
  try { const m = await (await fetch(`${API}/api/plan?meta=1`)).json(); if (Array.isArray(m.origins) && Array.isArray(m.vibes)) { meta = m; drawFrom(); drawVibes(); } } catch { /* the form still works with the defaults */ }
}
init();
