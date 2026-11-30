"use client";

import { BellRing, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { fmt, MONTHS } from "@/lib/engine";
import { useAccount } from "@/lib/use-account";
import { SignInButton } from "./sign-in";

/** "Email me if the fare drops": sets an alert 10% under today's cheapest return fare. */
export function FareAlert({ from, destId, month, price }: { from: string; destId: string; month: number; price: number }) {
  const { isSignedIn } = useAccount();
  const [busy, setBusy] = useState(false);
  const threshold = Math.floor((price * 0.9) / 100) * 100;

  const set = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/me/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "fare", destId, from, month, threshold }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error || "Couldn't set the alert");
      toast(`Alert set. We'll email you if ${MONTHS[month - 1]} fares fall below ${fmt(threshold)}.`);
    } catch (e) {
      toast((e as Error).message || "Couldn't set the alert. Try again");
    } finally {
      setBusy(false);
    }
  };

  const label = <><BellRing /> Email me if it drops below {fmt(threshold)}</>;
  return isSignedIn ? (
    <Button variant="outline" size="sm" className="mb-2.5 w-full" disabled={busy} onClick={set}>{busy ? <Loader2 className="animate-spin" /> : null}{label}</Button>
  ) : (
    <SignInButton title="Get a fare alert" description="Sign in with Google and we'll email you when this fare drops.">
      <Button variant="outline" size="sm" className="mb-2.5 w-full">{label}</Button>
    </SignInButton>
  );
}