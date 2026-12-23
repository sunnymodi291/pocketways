// "Surprise me" and the trip countdown. Both open in one card over the popup, so the form itself stays as it was.
// Loaded before popup.js, which starts it with initTrip(); it uses popup.js's helpers only once the popup is running.
let trip = null; // the one trip being counted down to, kept on this device

const CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const PLANE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 22h20"/><path d="M6.36 17.4 4 17l-2-4 1.1-.55a2 2 0 0 1 1.8 0l.17.1a2 2 0 0 0 1.8 0L8 12 5 6l.9-.45a2 2 0 0 1 2.09.2l4.02 3a2 2 0 0 0 2.1.2l4.19-2.06a2.41 2.41 0 0 1 1.73-.17L21 7a1.4 1.4 0 0 1 .87 1.99l-.38.76c-.23.46-.6.84-1.07 1.08L7.58 17.2a2 2 0 0 1-1.22.18Z"/></svg>';
const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>';
const COMPASS = '<svg class="compass" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3z"/></svg>';
const BAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="7" width="16" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M9 11v5M15 11v5"/></svg>';

const sheet = () => $("sheet");
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; if (fn) b.onclick = fn; return b; };
let spinT = 0;

/** Shows the card with these parts, replacing whatever it held. */
function openSheet(label, ...parts) {
  clearTimeout(rateT); // the rating card never lands on top of this one; a later search brings it back
  const d = sheet(), x = button("x", "", () => d.close()); x.setAttribute("aria-label", "Close"); x.append(svgNode(CROSS)); // drawn, so it sits dead centre
  d.replaceChildren(x, ...parts.filter(Boolean)); d.setAttribute("aria-label", label);
  if (!d.open) d.showModal();
  d.tabIndex = -1; d.focus(); // the card takes focus, so opening it does not ring the close button; Tab still reaches it
}

// ---------- surprise me ----------
let pool = null, lastPick = "";

function spin() {
  const { j, p } = pool;
  const others = j.trips.filter((t) => t.id !== lastPick);
  const t = (others.length ? others : j.trips)[Math.floor(Math.random() * (others.length || j.trips.length))];
  lastPick = t.id;

  const tile = el("span", "reel"), name = el("h2"), info = el("p", "say"), acts = el("div", "acts2");
  const show = (x) => { tile.replaceChildren(placeIcon(x.icon || PLACE_OF[x.id])); name.textContent = x.name; };
  openSheet("Surprise trip", el("p", "eyebrow", "Your surprise trip"), tile, name, info, acts);

  const land = () => {
    show(t); tile.classList.add("landed");
    const bits = [t.state, `${inr(t.pp || t.total)} per person`, t.travel].filter(Boolean);
    info.textContent = bits.join(" · ");
    const go = button("primary", "", () => pickDate(t, p)), fly = el("span", "takeoff"); fly.append(svgNode(PLANE), svgNode(PIN)); go.append(fly, "I'm going");
    const again = button("secondary", "", spin); again.append(svgNode(COMPASS), "Spin again");
    const see = el("a", "secondary", "Full plan"); see.href = link(t.id, p); see.target = "_blank"; see.rel = "noopener"; see.append(svgNode(ICON.out));
    acts.replaceChildren(go, ...(j.trips.length > 1 ? [again] : []), see);
  };
  clearTimeout(spinT);
  if (calm() || j.trips.length < 2) return land();
  // the reel: names flick past, slower and slower, then stop on the pick
  let wait = 60;
  let i = Math.floor(Math.random() * j.trips.length);
  const tick = () => {
    if (!sheet().open) return;
    if (wait > 230) return land();
    show(j.trips[i++ % j.trips.length]); info.textContent = "Picking a place…";
    wait *= 1.13; spinT = setTimeout(tick, wait);
  };
  tick();
}

async function surprise() {
  const b = $("surprise"); readForm(); put(PREF, prefs); showErr(""); b.disabled = true;
  try {
    const r = await fetch(`${API}/api/plan?${planQuery(prefs, { limit: 24 })}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !Array.isArray(j.trips)) return showErr(j.error || "Couldn't pick a place this time. Please try again.");
    if (!j.trips.length) return showErr("Nothing fits these settings yet. Try a higher budget, more days or another month.");
    pool = { j, p: pOf(prefs) }; spin();
  } catch { showErr("No connection. Check your internet and try again."); }
  finally { b.disabled = false; }
}

// ---------- picking the date (our own calendar, no native control) ----------
function pickDate(t, p) {
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // start on the month that was searched for, this year or next
  let view = new Date(today.getFullYear() + (p.month - 1 < today.getMonth() ? 1 : 0), p.month - 1, 1), chosen = null;
  const first = new Date(today.getFullYear(), today.getMonth(), 1), last = new Date(today.getFullYear() + 1, today.getMonth(), 1);

  const title = el("b"), grid = el("div", "cal");
  const ok = button("primary", "Pick a start date", () => startCountdown(t, p, isoDay(chosen))); ok.disabled = true;
  const prev = button("nav", "", () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); draw(); }); prev.setAttribute("aria-label", "Previous month"); prev.append(svgNode(ICON.left));
  const next = button("nav", "", () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); draw(); }); next.setAttribute("aria-label", "Next month"); next.append(svgNode(ICON.right));
  const head = el("div", "calhead"); head.append(prev, title, next);

  function draw() {
    title.textContent = view.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    prev.disabled = view <= first; next.disabled = view >= last;
    grid.replaceChildren(...["M", "T", "W", "T", "F", "S", "S"].map((d) => el("i", "", d)));
    for (let k = (view.getDay() + 6) % 7; k > 0; k--) grid.append(el("span"));
    const n = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= n; d++) {
      const day = new Date(view.getFullYear(), view.getMonth(), d);
      const b = button("", String(d), () => { chosen = day; ok.disabled = false; ok.textContent = `Start countdown · ${d} ${MON[day.getMonth()]}`; draw(); });
      b.disabled = day < today;
      b.setAttribute("aria-label", dshort(day));
      b.setAttribute("aria-pressed", String(!!chosen && chosen.getTime() === day.getTime()));
      grid.append(b);
    }
  }
  draw();
  const swap = trip && trip.id !== t.id ? el("p", "say small", `This replaces your ${trip.name} countdown.`) : null;
  openSheet("Pick your start date", el("h2", "", `When do you leave for ${t.name}?`), head, grid, swap, ok);
}

// ---------- the countdown ----------
/** What to pack, from the kind of place and the month of travel. */
function packList(icon, month) {
  const list = ["ID proof", "Tickets and bookings", "Phone charger", "Medicines", "Cash and UPI"];
  const has = (re) => re.test(icon || "");
  if (has(/umbrella|waves|sail|palm|ship|fish/)) list.push("Sunscreen", "Swimwear");
  if (has(/mountain|snow/)) list.push("Warm jacket", "Walking shoes");
  if (has(/snow/) || (has(/mountain/) && [11, 12, 1, 2].includes(month))) list.push("Thermals and gloves");
  if (has(/tree|paw|leaf|trees|tent|binoculars/)) list.push("Insect repellent", "Walking shoes");
  if (has(/castle|landmark|church|temple|flame/)) list.push("Clothes that cover shoulders and knees");
  if ([6, 7, 8, 9].includes(month)) list.push("Umbrella or rain jacket");
  return [...new Set(list)];
}

const saveTrip = () => put(TRIP, trip);

function startCountdown(t, p, date) {
  trip = { id: t.id, name: t.name, icon: t.icon || PLACE_OF[t.id], pp: t.pp || t.total, travel: t.travel, date, p, done: [], told: [] };
  saveTrip(); drawTrip(); redrawCards(); showTrip(true);
}

/** "12 days to go" and friends. */
function tripWords(d) {
  if (d > 1) return [String(d), "days to go"];
  if (d === 1) return ["1", "day to go"];
  if (d === 0) return ["Today", "you leave"];
  return [`Day ${1 - d}`, "of your trip"];
}

function showTrip(fresh) {
  if (!trip) return;
  const d = daysUntil(trip.date), [big, small] = tripWords(d);
  const start = dparse(trip.date), end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + trip.p.days - 1);
  const ic = el("span", "reel small2" + (fresh ? " landed" : "")); ic.append(placeIcon(trip.icon));
  const count = el("p", "count"); count.append(el("b", "", big), el("span", "", small));

  const items = packList(trip.icon, start.getMonth() + 1);
  const bar = el("i"), meter = el("div", "meter"); meter.append(bar);
  const packed = el("p", "packed");
  const tally = () => {
    const n = items.filter((x) => trip.done.includes(x)).length;
    const all = n === items.length;
    packed.replaceChildren(el("b", "", all ? "All packed. Have a great trip!" : "Packing list"), el("span", "", `${n} of ${items.length}`));
    bar.style.width = (100 * n) / items.length + "%";
  };
  const list = el("div", "pack");
  for (const x of items) {
    const b = button("", "", () => {
      trip.done = trip.done.includes(x) ? trip.done.filter((y) => y !== x) : [...trip.done, x];
      b.setAttribute("aria-pressed", String(trip.done.includes(x))); saveTrip(); tally(); drawTrip();
    });
    // the tick has its own box, so crossing out the words never runs through it
    const box = el("span", "box"); box.append(svgNode(ICON.check)); b.append(box, el("span", "tx", x));
    b.setAttribute("aria-pressed", String(trip.done.includes(x))); list.append(b);
  }
  tally();

  const see = el("a", "secondary", "Full plan and costs"); see.append(svgNode(ICON.out)); see.href = link(trip.id, trip.p); see.target = "_blank"; see.rel = "noopener";
  // one tap, and an Undo in case it was a slip
  const drop = button("textlink danger", "Cancel trip", () => {
    const old = trip, set = (x) => { trip = x; saveTrip(); drawTrip(); redrawCards(); };
    set(null); sheet().close();
    toast(`${old.name} trip cancelled.`, "Undo", () => set(old));
  });
  const foot = el("div", "sheetfoot"); foot.append(see, drop);
  openSheet("Your trip", ic, el("h2", "", trip.name), el("p", "say small", `${dshort(start)} to ${dshort(end)}`), count, meter, packed, list, foot);
}

/** The banner at the top of the form. While a trip is planned it takes the long weekend's place, so there is only ever one. */
function drawTrip() {
  const box = $("trip");
  if (trip && daysUntil(trip.date) <= -trip.p.days) { trip = null; saveTrip(); } // it is over
  box.hidden = !trip;
  if (!trip) return drawWeekend(weekend);
  $("wk").hidden = true;
  const d = daysUntil(trip.date);
  const items = packList(trip.icon, dparse(trip.date).getMonth() + 1);
  $("tripIc").replaceChildren(placeIcon(trip.icon));
  $("tripT").textContent = d > 0 ? `${trip.name} in ${d} ${d === 1 ? "day" : "days"}` : d === 0 ? `${trip.name} today!` : `Enjoy ${trip.name}!`;
  $("tripS").textContent = `${dshort(dparse(trip.date))} · ${items.filter((x) => trip.done.includes(x)).length} of ${items.length} packed`;
}

/** The "Going" button on a result or saved card. */
function goingButton(t, p) {
  const on = !!trip && trip.id === t.id;
  const b = tbtn(BAG, on ? "See your countdown" : "Start a countdown", on, () => (trip && trip.id === t.id ? showTrip() : pickDate(t, p)));
  b.append(el("span", "", "Going"));
  return b;
}

/** Cards on screen show which place is planned, so they are redrawn when that changes. */
function redrawCards() { if (cur) drawList(); if (!$("p-saved").hidden) drawSaved(); }

function initTrip(stored) {
  trip = stored && stored.date && stored.p ? { done: [], told: [], ...stored } : null;
  $("surprise").onclick = surprise;
  $("trip").onclick = () => showTrip();
  sheet().addEventListener("close", () => clearTimeout(spinT));
  drawTrip();
}
