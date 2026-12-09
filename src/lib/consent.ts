"use client";

import { useSyncExternalStore } from "react";

/**
 * The visitor's choice. Pages and clicks are counted for everyone, but anonymously: only a temporary id that disappears
 * when the tab closes, nothing kept on the device, and never linked to an account. "Allow" adds a random device id (so a
 * returning visitor can be told from a new one) and, when signed in, links the visit to the account. "No thanks" (or
 * ignoring the notice) stays anonymous and forgets the device id. Kept in local storage so it is asked once.
 */
const KEY = "pw-consent";
const EVENT = "pw-consent";
export type Choice = "yes" | "no" | null;

export function getConsent(): Choice {
  try { const v = localStorage.getItem(KEY); return v === "yes" || v === "no" ? v : null; } catch { return null; }
}

export function setConsent(c: "yes" | "no") {
  try {
    localStorage.setItem(KEY, c);
    if (c === "no") { localStorage.removeItem("pw-pid"); sessionStorage.removeItem("pw-id"); } // forget the device and stop linking this visit to an account
  } catch { /* storage blocked: nothing will be recorded anyway */ }
  window.dispatchEvent(new Event(EVENT));
}

/** True when anonymous recording is allowed right now: the browser does not say Do Not Track, it is not an automated browser and it is not an admin page. Needs no consent. */
export function mayTrack(): boolean {
  try {
    return navigator.doNotTrack !== "1" && !navigator.webdriver && !location.pathname.startsWith("/admin") && window.self === window.top; // not inside a frame (the admin heatmap)
  } catch { return false; }
}

/** True only when they pressed Allow: the one thing that may link a visit to a device or an account. */
export const mayLink = (): boolean => getConsent() === "yes" && mayTrack();

/** A random id for this device, made only after they agreed. It is what lets "returning visitor" be counted. */
export function deviceId(): string | null {
  try {
    if (getConsent() !== "yes") return null;
    let v = localStorage.getItem("pw-pid");
    if (!v) { v = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem("pw-pid", v); }
    return v;
  } catch { return null; }
}

const subscribe = (cb: () => void) => { window.addEventListener(EVENT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); }; };
/** The current choice, kept up to date; null on the server and before they choose. */
export const useConsent = (): Choice => useSyncExternalStore(subscribe, getConsent, () => null);
