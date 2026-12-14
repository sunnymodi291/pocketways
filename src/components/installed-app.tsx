"use client";

import { useEffect } from "react";

/** True when the app was opened from the home screen or installed, not in a browser tab. */
export const isInstalled = (): boolean => {
  try { return window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true; } catch { return false; }
};

/** Runs before the page paints (in <head>): marks the page so the opening screen shows from the very first frame, once per launch. */
export const SPLASH_SCRIPT = `try{var s=matchMedia("(display-mode: standalone)").matches||matchMedia("(display-mode: fullscreen)").matches||navigator.standalone===true;if(s&&!sessionStorage.getItem("pw-splash"))document.documentElement.classList.add("pw-splash")}catch(e){}`;

const SHOW_MS = 1300;

/**
 * The installed app's opening screen, and the few things that make it feel like an app instead of a browser tab:
 * the splash fades out once the page is ready, and a refresh by keyboard or the browser's context menu is turned off.
 * Does nothing at all in a normal browser tab.
 */
export function InstalledApp() {
  useEffect(() => {
    if (!isInstalled()) return;
    const root = document.documentElement;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (root.classList.contains("pw-splash")) {
      const wait = Math.max(0, SHOW_MS - performance.now());
      timers.push(setTimeout(() => {
        root.classList.add("pw-splash-out");
        timers.push(setTimeout(() => { root.classList.remove("pw-splash", "pw-splash-out"); try { sessionStorage.setItem("pw-splash", "1"); } catch { /* private mode */ } }, 400));
      }, wait));
    }
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "f5" || ((e.ctrlKey || e.metaKey) && k === "r")) e.preventDefault();
    };
    const menu = (e: MouseEvent) => { if (!(e.target as Element | null)?.closest?.("input, textarea, [contenteditable]")) e.preventDefault(); };
    window.addEventListener("keydown", key);
    window.addEventListener("contextmenu", menu);
    return () => { timers.forEach(clearTimeout); window.removeEventListener("keydown", key); window.removeEventListener("contextmenu", menu); };
  }, []);

  return (
    <div className="pw-splash-root" aria-hidden>
      <div className="pw-splash-glow" />
      <div className="pw-splash-body">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={96} height={96} className="pw-splash-logo" />
        <b className="pw-splash-name">Pocketways</b>
        <span className="pw-splash-tag">Trips that fit your pocket</span>
        <span className="pw-splash-dots"><i /><i /><i /></span>
      </div>
    </div>
  );
}
