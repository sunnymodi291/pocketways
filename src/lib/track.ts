"use client";

/**
 * Tells the server a booking link was pressed. Uses a beacon, which the browser sends even while the new tab opens,
 * and never throws, so counting can never get in the way of the click.
 */
export function logClick(info: { kind: "flight"; dest: string; from: string; month?: number; price?: number; mock?: boolean }) {
  try {
    const body = JSON.stringify(info);
    if (navigator.sendBeacon?.("/api/track/click", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/track/click", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch { /* never block the click */ }
}
