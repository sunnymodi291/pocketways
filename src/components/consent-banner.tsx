"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { setConsent, useConsent } from "@/lib/consent";

/** A small notice, asked once. Pages and buttons are counted anonymously either way; Allow adds recognising a returning visitor and, when signed in, linking to the account. */
export function ConsentBanner() {
  const choice = useConsent();
  const path = usePathname();
  const [ready, setReady] = useState(false); // the saved choice lives in the browser, so nothing is shown until it has been read (the server cannot know it)
  const [framed, setFramed] = useState(false); // the admin heatmap shows the page in a frame, where no notice belongs
  useEffect(() => { try { setFramed(window.self !== window.top); } catch { setFramed(true); } setReady(true); }, []);
  if (!ready || framed || choice !== null || path.startsWith("/admin") || path.startsWith("/privacy")) return null;
  return (
    <div role="dialog" aria-label="Help improve Pocketways" className="fixed inset-x-3 bottom-3 z-40 max-w-sm rounded-2xl border border-line bg-surface p-4 shadow-xl sm:inset-x-auto sm:left-4">
      <b className="block text-sm">Help us improve Pocketways?</b>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">We count which pages are opened and which buttons are pressed, anonymously, whatever you choose (never what you type). If you allow it, we can also recognise you when you come back and, if you are signed in, link it to your account. Change this any time in the <Link href="/privacy#choices" className="underline">privacy policy</Link>.</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={() => setConsent("yes")}>Allow</Button>
        <Button size="sm" variant="outline" onClick={() => setConsent("no")}>Keep anonymous</Button>
      </div>
    </div>
  );
}
