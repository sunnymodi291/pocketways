"use client";

import { Button } from "@/components/ui/button";
import { setConsent, useConsent } from "@/lib/consent";

/** Lets someone see and change the choice about recording pages and clicks. */
export function PrivacyChoice() {
  const c = useConsent();
  return (
    <div className="my-3 rounded-xl border border-line bg-surface p-4 not-prose">
      <p className="text-sm">On this device, pages and clicks are counted <b>{c === "yes" ? "with your permission: a returning visit is recognised and a signed-in visit is linked to your account" : c === "no" ? "anonymously only (you chose this)" : "anonymously only (you have not chosen yet)"}</b>.</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant={c === "yes" ? "default" : "outline"} onClick={() => setConsent("yes")}>Allow</Button>
        <Button size="sm" variant={c === "no" ? "default" : "outline"} onClick={() => setConsent("no")}>Anonymous only, forget this device</Button>
      </div>
    </div>
  );
}
