// Pocketways in a popup: a trip search (same engine as the website) and Waymate, the trip assistant.
// Both talk to the public Pocketways API, so the same limits apply as on the site.
const SITE = "https://pocketways.vercel.app";
// Opened from a local web server (development) it uses the local app; inside the extension it uses the live site.
const API = location.protocol.startsWith("http") ? "http://localhost:3100" : SITE;
const KEY = "waymate.chat", PREF = "pw.prefs", LAST = "pw.last";
const $ = (id) => document.getElementById(id);
const store = typeof browser !== "undefined" && browser.storage ? browser.storage.local : null;
const get = async (k) => { try { return store ? (await store.get(k))[k] : JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const put = (k, v) => { if (store) store.set({ [k]: v }); else localStorage.setItem(k, JSON.stringify(v)); };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const pretty = (id) => id.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
/** The website's own link for these settings: it opens the results with every filter applied, and a place's page when one is given. */
const siteUrl = (trip) => {
  const p = new URLSearchParams({ from: prefs.from, budget: String(prefs.budget), days: String(prefs.days), month: String(prefs.month), travelers: "1" });
  if (prefs.vibes.length) p.set("vibes", prefs.vibes.join(","));
  if (trip) p.set("trip", trip);
  return SITE + "/#" + p.toString();
};
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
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
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
  retry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></svg>',
};

// ---------- tabs ----------
function tab(name) {
  for (const t of ["trips", "chat"]) { $("p-" + t).hidden = t !== name; $("t-" + t).setAttribute("aria-selected", String(t === name)); }
  document.body.classList.toggle("chat", name === "chat");
  if (name === "chat") { left(); render(); $("q").focus(); }
  put(PREF, { ...prefs, tab: name }); prefs.tab = name;
}
$("t-trips").onclick = () => tab("trips");
$("t-chat").onclick = () => tab("chat");

// ---------- trip search ----------
let prefs = { from: "mumbai", budget: 15000, days: 4, month: ((new Date().getMonth() + 1) % 12) + 1, vibes: [], tab: "trips" };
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
const view = (v) => { prefs.view = v; put(PREF, prefs); $("formView").hidden = v !== "form"; $("goBar").hidden = v !== "form"; $("resView").hidden = v !== "res"; };
$("edit").onclick = () => view("form");
const showErr = (m) => { const e = $("err"); e.textContent = m || ""; e.hidden = !m; };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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

/** Draws the result list for the settings in `prefs`; used after a search and when the popup is opened again. */
function showResults(j) {
    const city = (meta.origins.find((o) => o.id === prefs.from) || { name: pretty(prefs.from) }).name;
    const vibes = prefs.vibes.map((v) => (meta.vibes.find((x) => x.id === v) || { label: v }).label);
    $("sumtxt").replaceChildren(document.createTextNode(`${city} · ${inr(prefs.budget)} · ${prefs.days} days · ${MON[prefs.month - 1]}`), el("small", "", vibes.length ? vibes.join(", ") : "Any mood"));
    const out = $("out"); out.replaceChildren();
    if (!j.trips.length) out.append(el("div", "note", `Nothing fits ${inr(prefs.budget)} for ${prefs.days} days in ${MON[prefs.month - 1]}. Try a higher budget, more days or another month, or ask Waymate.`));
    else {
      j.trips.forEach((t, i) => {
        const a = el("a", "trip"); a.href = siteUrl(t.id); a.target = "_blank"; a.rel = "noopener";
        const tag = el("span", "tag " + (t.season === "peak" ? "pk" : t.season === "off" ? "off" : ""), t.season === "peak" ? "Best time" : t.season === "off" ? "Off-season" : "Good time");
        a.append(el("span", "n", String(i + 1)), el("b", "", t.name), el("span", "tot", inr(t.total)), el("small", "", `${t.state} · ${t.travel}`), tag);
        out.append(a);
      });
      const more = el("a", "more", `See all ${j.count} places, maps and full costs ↗`); more.href = siteUrl(); more.target = "_blank"; more.rel = "noopener"; out.append(more);
    }
    $("site").href = siteUrl();
}

$("tf").onsubmit = async (e) => {
  e.preventDefault();
  prefs.budget = Math.max(1000, Math.min(1000000, Number($("budget").value) || 15000));
  prefs.days = Math.max(1, Math.min(15, Math.round(Number($("days").value)) || 4));
  $("budget").value = prefs.budget; $("days").value = prefs.days; drawQuick();
  put(PREF, prefs); showErr("");
  const go = $("go"); go.disabled = true; go.textContent = "Searching…";
  try {
    const q = new URLSearchParams({ from: prefs.from, budget: prefs.budget, days: prefs.days, month: prefs.month, vibes: prefs.vibes.join(",") });
    const r = await fetch(`${API}/api/plan?${q}`);
    const j = await r.json().catch(() => ({}));
    if (r.status === 404) return showErr("The trip search isn't live on Pocketways yet. Please try again after the next site update, or use Ask Waymate.");
    if (!r.ok || !Array.isArray(j.trips)) return showErr(j.error || "The search didn't work this time. Please try again.");
    showResults(j); put(LAST, { j, p: { from: prefs.from, budget: prefs.budget, days: prefs.days, month: prefs.month, vibes: prefs.vibes } });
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
    for (const id of m.places || []) { const a = el("a", "", "📍 " + pretty(id)); a.href = siteUrl(id); a.target = "_blank"; a.rel = "noopener"; c.append(a); }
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
  $("send").disabled = busy;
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
  document.querySelectorAll("[data-av]").forEach((a) => { a.replaceChildren(svgNode(AV)); });
  $("form").onsubmit = (e) => { e.preventDefault(); ask($("q").value); };
  $("q").oninput = () => { $("send").disabled = busy || $("q").value.trim().length < 2; };
  $("clear").onclick = () => { msgs = []; save(); render(); $("q").focus(); };
  const [saved, chat, last] = await Promise.all([get(PREF), get(KEY), get(LAST)]);
  if (saved && typeof saved === "object") prefs = { ...prefs, ...saved };
  if (Array.isArray(chat)) msgs = chat;
  $("budget").value = prefs.budget; $("days").value = prefs.days;
  drawMonths(); drawFrom(); drawVibes(); drawQuick();
  // reopening the popup brings back the results you were looking at, for the settings that produced them
  if (prefs.view === "res" && last && last.j && Array.isArray(last.j.trips) && last.p) {
    prefs = { ...prefs, ...last.p };
    $("budget").value = prefs.budget; $("days").value = prefs.days; drawMonths(); drawFrom(); drawVibes(); drawQuick();
    showResults(last.j); view("res");
  }
  tab(prefs.tab === "chat" ? "chat" : "trips");
  try { const m = await (await fetch(`${API}/api/plan?meta=1`)).json(); if (Array.isArray(m.origins) && Array.isArray(m.vibes)) { meta = m; drawFrom(); drawVibes(); } } catch { /* the form still works with the defaults */ }
}
init();
