"use client";

import { BadgeCheck, Banknote, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { convert, moneyFor } from "@/lib/travel-notes";
import type { Destination } from "@/lib/types";
import { cn } from "@/lib/utils";

const fmtNum = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: n < 10 ? 1 : 0 });

/** Visa and money notes for a place outside India: the visa note from the guide, passport reminders and today's rate. */
export function TravelNotes({ d }: { d: Destination }) {
  const money = moneyFor(d.country);
  const [rate, setRate] = useState<number | null>(null);
  useEffect(() => {
    if (!money || money.code === "INR") return;
    let live = true;
    fetch(`/api/rates?code=${money.code}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && typeof j?.perInr === "number" && setRate(j.perInr))
      .catch(() => {});
    return () => { live = false; };
  }, [money?.code]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d.intl) return null;

  const row = "flex items-start gap-3";
  const ico = "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg";
  return (
    <div className="space-y-3 text-[13px]">
      <div className={row}>
        <span className={cn(ico, d.visaEasy ? "bg-good/10 text-good" : "bg-primary/10 text-primary")}>{d.visaEasy ? <BadgeCheck className="size-4" /> : <FileText className="size-4" />}</span>
        <div className="min-w-0">
          <b className="block">Visa for Indian passports{d.visaEasy && <span className="ml-1.5 rounded bg-good/10 px-1.5 py-0.5 text-[10px] font-semibold text-good">EASY</span>}</b>
          <span className="text-muted-foreground">{d.visa ?? "Check the official embassy or immigration site for the current rules."}</span>
          <span className="mt-1 block text-[11px] text-muted-foreground">Passport valid for at least 6 months after you return, with blank pages. Rules change, so confirm on the country&apos;s official site before you book.</span>
        </div>
      </div>
      {money && (
        <div className={row}>
          <span className={cn(ico, "bg-primary/10 text-primary")}><Banknote className="size-4" /></span>
          <div className="min-w-0">
            <b className="block">Money: {money.name} ({money.code})</b>
            {rate ? (
              <span className="text-muted-foreground">₹1,000 ≈ <b className="text-foreground tabular-nums">{fmtNum(convert(1000, rate))} {money.code}</b> · ₹10,000 ≈ <b className="text-foreground tabular-nums">{fmtNum(convert(10000, rate))} {money.code}</b> <span className="text-[11px]">(today&apos;s mid-market rate; exchange counters charge more)</span></span>
            ) : (
              <span className="text-muted-foreground">Compare a forex card with cash before you go.</span>
            )}
            {money.note && <span className="mt-1 block text-[11px] text-muted-foreground">{money.note}</span>}
            <span className="mt-1 block text-[11px] text-muted-foreground">Airport counters give poor rates: change a little for the first day and use a forex card or withdraw from a bank ATM after that.</span>
          </div>
        </div>
      )}
    </div>
  );
}
