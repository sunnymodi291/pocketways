"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { useEdits, editKey } from "@/lib/edits";
import { destOf, evaluate, guideState, itinerary, originOf } from "@/lib/engine";
import { useTrip } from "@/lib/store";

const KEY = "tw-offline";

/** Writes the saved trips, with their itineraries, in a plain form that public/offline.html can show without the app. */
function writeSnapshot() {
  try {
    const { saved } = useTrip.getState();
    const { plans } = useEdits.getState();
    const out = saved.flatMap((s) => {
      const d = destOf(s.id);
      const o = originOf(s.from);
      if (!d || !o) return [];
      const edited = plans[editKey(s.id, s.from, s.days, s.stay)];
      const st = guideState({ from: s.from, days: s.days, stay: s.stay, month: d.best[0] ?? 1 });
      const plan = edited?.length === s.days ? edited : itinerary(st, evaluate(st, d));
      return [{ id: s.id, name: d.name, fromName: o.name, days: s.days, edited: plan === edited, plan }];
    });
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch { /* storage full or blocked: offline page just shows nothing */ }
}

/**
 * Makes the app work without a connection:
 * registers the service worker (production only), keeps an offline copy of saved trips, and tells people when
 * the connection drops or returns.
 */
export function OfflineSupport() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    useTrip.getState().loadSaved();
    useEdits.getState().hydrate();
    writeSnapshot();
    let t: ReturnType<typeof setTimeout> | undefined;
    const later = () => { clearTimeout(t); t = setTimeout(writeSnapshot, 800); };
    const a = useTrip.subscribe((s, p) => { if (s.saved !== p.saved) later(); });
    const b = useEdits.subscribe((s, p) => { if (s.plans !== p.plans) later(); });
    const off = () => toast("You're offline", { description: "Saved trips still open from the home screen." });
    const on = () => toast("Back online");
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => { a(); b(); clearTimeout(t); window.removeEventListener("offline", off); window.removeEventListener("online", on); };
  }, []);
  return null;
}