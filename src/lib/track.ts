"use client";

import { classify, type Step } from "./source";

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

/**
 * Counts one step of this visit (visited, opened a trip, saw a live fare, clicked Book), once per visit, with where the
 * visit came from. Sends nothing when the browser says Do Not Track, and nothing about the person.
 */
export function trackStep(step: Step) {
  try {
    if (navigator.doNotTrack === "1" || location.pathname.startsWith("/admin")) return;
    const flag = `pw-step:${step}`;
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, "1");
    beacon("/api/track/step", JSON.stringify({ step, source: sourceOfVisit() }));
  } catch { /* never throw */ }
}
