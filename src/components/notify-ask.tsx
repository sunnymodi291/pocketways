"use client";

import { useEffect } from "react";
import { useAccount } from "@/lib/use-account";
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
  const { isLoaded, isSignedIn, user } = useAccount();
  const who = isSignedIn ? (user?.id ?? "in") : "out";
  useEffect(() => {
    if (!isLoaded) return; // wait to learn whether they are signed in, so the device is linked to the right account
    (async () => {
      if (!pushSupported() || Notification.permission === "denied") return;
      // the installed app asks every time it opens until answered; a browser tab waits a week after the box was closed
      const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (Notification.permission === "default" && !installed && recentlyAsked()) return;
      const have = await currentSub();
      if (have) {
        // already subscribed: tell the server who this device belongs to now (they may have signed in since), once per visit
        try {
          if (sessionStorage.getItem("tw-push-linked2") === who) return; // once per account, so signing in later links it
          sessionStorage.setItem("tw-push-linked2", who);
        } catch { /* storage blocked */ }
        await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: have.toJSON() }) }).catch(() => {});
        return;
      }
      if (!(await pushAvailable())) return;
      const r = await enablePush(); // opens the browser's permission box when it has not been answered yet
      if (r === "on") trackStep("push");
      else if (Notification.permission === "default") { try { localStorage.setItem(ASKED, String(Date.now())); } catch { /* storage blocked */ } }
    })();
  }, [isLoaded, who]);
  return null;
}
