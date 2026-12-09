"use client";

import { useEffect } from "react";
import { enablePush, pushAvailable, pushSupported, currentSub } from "@/lib/push-client";
import { trackStep } from "@/lib/track";

const ASKED = "tw-push-asked";
const WAIT_DAYS = 7; // someone who closed the prompt without choosing is asked again after this long

const recentlyAsked = () => {
  try { const t = Number(localStorage.getItem(ASKED)); return !!t && Date.now() - t < WAIT_DAYS * 864e5; } catch { return true; }
};

/**
 * Asks for notification permission as soon as someone opens the site (or the installed app). Nothing is drawn.
 *  - Allowed: this device is subscribed quietly, and nothing is shown in the account.
 *  - Blocked: the browser never lets a site ask again, so the account page offers "Turn on" (see PushCard).
 *  - Closed without choosing: asked again after a week.
 */
export function NotifyAsk() {
  useEffect(() => {
    (async () => {
      if (!pushSupported() || Notification.permission === "denied") return;
      // the installed app asks every time it opens until answered; a browser tab waits a week after the box was closed
      const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (Notification.permission === "default" && !installed && recentlyAsked()) return;
      if (await currentSub()) return;
      if (!(await pushAvailable())) return;
      const r = await enablePush(); // opens the browser's permission box when it has not been answered yet
      if (r === "on") trackStep("push");
      else if (Notification.permission === "default") { try { localStorage.setItem(ASKED, String(Date.now())); } catch { /* storage blocked */ } }
    })();
  }, []);
  return null;
}
