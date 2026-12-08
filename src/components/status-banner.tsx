"use client";

import { Info, X } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * A notice from the admin ("Booking emails are late today"), shown to every visitor until they close it.
 * It floats above the bottom edge (clear of the Add buttons on phones) so it never covers the page header.
 */
export function StatusBanner() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let live = true;
    fetch("/api/status").then((r) => (r.ok ? r.json() : null)).then((j) => {
      const m = typeof j?.banner === "string" ? j.banner : "";
      if (live && m && sessionStorage.getItem("pw-banner") !== m) setMsg(m);
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!msg) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-xl items-start gap-2.5 rounded-2xl border border-primary/40 bg-surface p-3 pr-2 shadow-lg sm:bottom-4">
      <Info className="mt-0.5 size-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-sm break-words">{msg}</p>
      <button type="button" aria-label="Close notice" onClick={() => { sessionStorage.setItem("pw-banner", msg); setMsg(""); }} className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-surface-2 hover:text-foreground"><X className="size-4" /></button>
    </div>
  );
}
