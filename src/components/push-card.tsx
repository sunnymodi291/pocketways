"use client";

import { BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { trackStep } from "@/lib/track";
import { currentSub, enablePush, pushAvailable, pushSupported } from "@/lib/push-client";

/**
 * Shown only for someone who closed the browser's permission box without choosing (the site asks as soon as they arrive, see NotifyAsk).
 * "Turn on" asks again. Nothing is shown when notifications are allowed, or when they are blocked.
 */
export function PushCard() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    (async () => {
      if (!pushSupported() || Notification.permission !== "default" || !(await pushAvailable()) || (await currentSub())) return;
      setShow(true);
    })();
  }, []);
  if (!show) return null;

  const turnOn = async () => {
    const r = await enablePush();
    if (r === "on") { setShow(false); trackStep("push"); toast("Notifications are on"); }
    else if (r === "denied") setShow(false); // they chose Block this time
    else toast("Couldn't turn notifications on. Try again");
  };

  return (
    <div className="border-b border-line px-5 py-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><BellOff className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <b className="block text-sm font-medium">Notifications are off on this device</b>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Turn them on to get price drops and trip reminders as a notification, as well as by email.</p>
          <button type="button" onClick={turnOn} className="mt-3 h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">Turn on notifications</button>
        </div>
      </div>
    </div>
  );
}
