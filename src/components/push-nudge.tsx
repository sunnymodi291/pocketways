"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { currentSub, enablePush, pushAvailable, pushSupported } from "@/lib/push-client";
import { trackStep } from "@/lib/track";
import { useAccount } from "@/lib/use-account";

const KEY = "tw-nudge";
const WAIT_DAYS = 14; // after one offer, the next comes no sooner than this

const TEXT = {
  trip: ["Get alerted when this trip gets cheaper", "Turn on notifications and we'll tell you about price drops and your trip day."],
  alert: ["Get the alert as a notification", "Turn on notifications to hear about this price drop the moment it happens, not only by email."],
} as const;

/**
 * Offers notifications to a signed-in person right after they save a trip or set a fare alert, when they are most likely to want them.
 * Shown only when notifications are off but can still be turned on (not allowed yet, not blocked), and at most once every 14 days.
 * Nothing is drawn by this component itself: the offer is a toast with "Turn on" and "Not now".
 */
export function PushNudge() {
  const { isSignedIn } = useAccount();
  const busy = useRef(false);
  useEffect(() => {
    if (!isSignedIn) return;
    const on = (e: Event) => {
      const reason = (e as CustomEvent<"trip" | "alert">).detail === "alert" ? "alert" : "trip";
      void (async () => {
        if (busy.current) return;
        busy.current = true;
        try {
          if (!pushSupported() || Notification.permission !== "default") return; // allowed already, or blocked (no site can ask again)
          const last = Number(localStorage.getItem(KEY));
          if (last && Date.now() - last < WAIT_DAYS * 864e5) return;
          if ((await currentSub()) || !(await pushAvailable())) return;
          localStorage.setItem(KEY, String(Date.now())); // counts as offered, whatever they answer
          setTimeout(() => {
            toast(TEXT[reason][0], {
              description: TEXT[reason][1],
              duration: 15_000,
              action: {
                label: "Turn on",
                onClick: async () => {
                  const r = await enablePush();
                  if (r === "on") { trackStep("push"); toast("Notifications are on"); }
                  else if (r !== "denied") toast("Couldn't turn notifications on. Try again");
                },
              },
              cancel: { label: "Not now", onClick: () => {} },
            });
          }, 1800); // after the "Saved" message, so they don't overlap
        } catch { /* storage blocked: skip the offer */ } finally { busy.current = false; }
      })();
    };
    window.addEventListener("tw:nudge", on);
    return () => window.removeEventListener("tw:nudge", on);
  }, [isSignedIn]);
  return null;
}
