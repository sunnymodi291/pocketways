"use client";

import { mayLink, mayTrack } from "./consent";
import { classify, deviceOf, type Step } from "./source";

const beacon = (url: string, body: string) => {
  try {
    if (navigator.sendBeacon?.(url, new Blob([body], { type: "application/json" }))) return;
    void fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch { /* counting must never get in the way */ }
};

/**
 * Tells the server a booking link was pressed. Uses a beacon, which the browser sends even while the new tab opens,
 * and never throws, so counting can never get in the way of the click.
 */
export function logClick(info: { kind: "flight"; dest: string; from: string; month?: number; price?: number; mock?: boolean }) {
  beacon("/api/track/click", JSON.stringify({ ...info, ref: location.pathname }));
  trackStep("book");
}

/** Where this visit came from, worked out once and kept for the tab (a short word like "google", never an address). */
function sourceOfVisit(): string {
  try {
    const kept = sessionStorage.getItem("pw-src");
    if (kept) return kept;
    const q = new URLSearchParams(location.search);
    const src = classify({ ref: q.get("utm_source") || q.get("ref"), referrer: document.referrer, self: location.hostname });
    sessionStorage.setItem("pw-src", src);
    return src;
  } catch { return "direct"; }
}

/** A random word for this tab's visit, made once and kept only in the tab (gone when it closes). It is not tied to the person. */
export function visitId(): string {
  let v = sessionStorage.getItem("pw-vid");
  if (!v) { v = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); sessionStorage.setItem("pw-vid", v); }
  return v;
}

/**
 * When the person is signed in, tells the server which account this visit belongs to (the server reads the account from
 * the session, never from this request). Tried again on each page load until it works. Sends nothing for visitors who
 * are not signed in beyond the check itself, and nothing when Do Not Track is on.
 */
export function identifyVisit() {
  try {
    if (!mayLink() || sessionStorage.getItem("pw-id")) return; // only after Allow
    void fetch("/api/track/identify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vid: visitId() }), keepalive: true })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j?.identified) sessionStorage.setItem("pw-id", "1"); })
      .catch(() => {});
  } catch { /* never throw */ }
}

/**
 * Counts one step of this visit (visited, opened a trip, saw a live fare, clicked Book), once per visit, with where the
 * visit came from. Sends nothing when the browser says Do Not Track, and nothing about the person.
 */
export function trackStep(step: Step) {
  try {
    if (!mayTrack()) return;
    const flag = `pw-step:${step}`;
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, "1");
    // the visit's start time lives only in this tab, so "how long until they got here" needs no id
    const began = Number(sessionStorage.getItem("pw-t0")) || Date.now();
    if (step === "visit" || !sessionStorage.getItem("pw-t0")) sessionStorage.setItem("pw-t0", String(began));
    beacon("/api/track/step", JSON.stringify({ step, source: sourceOfVisit(), device: deviceOf(window.innerWidth), vid: visitId(), secs: Math.round((Date.now() - began) / 1000) }));
  } catch { /* never throw */ }
}
