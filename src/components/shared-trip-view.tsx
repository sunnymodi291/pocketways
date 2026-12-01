"use client";

import { ArrowRight, BookOpen, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { editKey, useEdits } from "@/lib/edits";
import { MONTHS, fmt, destOf } from "@/lib/engine";
import type { SharedTripData } from "@/lib/shared-trip";
import { useTrip } from "@/lib/store";
import { DestPhoto } from "./dest-photo";
import { Header } from "./header";
import { ItineraryView } from "./itinerary-view";
import { SavedHost } from "./saved-host";
import { SiteFooter } from "./site-footer";
import { OpenSuggestions, TripSocial } from "./trip-social";
import { WeatherForecast } from "./weather-forecast";

/** Public, read-only view of a shared trip, with a button that copies it into the viewer's own trips. */
export function SharedTripView({ trip: t }: { trip: SharedTripData }) {
  const router = useRouter();
  const d = destOf(t.destId)!;

  const adoptPlan = () => {
    // keep the shared (possibly edited) itinerary as the viewer's own copy, save the trip, and open it in the planner
    useEdits.getState().hydrate();
    useEdits.getState().save(editKey(t.destId, t.fromId, t.days, t.stay), t.plan);
    const { saved, replaceSaved } = useTrip.getState();
    if (!saved.some((s) => s.id === t.destId && s.from === t.fromId && s.days === t.days)) {
      replaceSaved([{ id: t.destId, from: t.fromId, days: t.days, travelers: t.travelers, stay: t.stay as "budget", savedAt: Date.now() }, ...saved]);
    }
    toast("Added to My trips. You can edit it now.");
    const hash = `#from=${t.fromId}&days=${t.days}&month=${t.month}&travelers=${t.travelers}&stay=${t.stay}&trip=${t.destId}`;
    useTrip.getState().openFromHash(hash);
    router.push(`/${hash}`);
  };

  return (
    <>
      <Header />
      <SavedHost />
      <main id="main" className="mx-auto w-full max-w-[860px] px-4 pt-[92px] pb-4">
        <p className="mb-4 text-[13px] text-muted-foreground"><Link href="/" className="transition-colors hover:text-primary">Home</Link> › Shared trip</p>

        <DestPhoto d={d} className="mb-5 h-44 rounded-xl sm:h-56" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] leading-tight font-semibold tracking-tight">{t.destName} in {t.days} days</h1>
            <p className="mt-1 text-sm text-muted-foreground">From {t.fromName} · {MONTHS[t.month - 1]} · {t.travelers} {t.travelers === 1 ? "traveller" : "travellers"}{t.modeName ? ` · ${t.modeName}` : ""}</p>
            {t.edited && <p className="mt-2 inline-block rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[11.5px] font-medium text-primary">Personalised by whoever shared it</p>}
            <OpenSuggestions tripId={t.id} />
          </div>
          <Button size="lg" onClick={adoptPlan}><Users /> Use this plan <ArrowRight /></Button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="rounded-xl border border-primary bg-primary p-3 text-primary-foreground"><div className="text-[11px] text-primary-foreground/85">Per person</div><div className="text-xl font-bold tabular-nums">{fmt(t.perPerson)}</div></div>
          <div className="rounded-xl border border-line bg-surface p-3"><div className="text-[11px] text-muted-foreground">Group of {t.travelers}</div><div className="text-xl font-bold tabular-nums">{fmt(t.group)}</div></div>
        </div>

        <h2 className="mt-10 mb-3 text-xl font-semibold tracking-tight">Weather</h2>
        <WeatherForecast lat={d.lat} lng={d.lng} name={d.name} days={7} />

        <h2 className="mt-10 mb-3 text-xl font-semibold tracking-tight">Day-by-day plan</h2>
        <ItineraryView days={t.plan} />

        <TripSocial tripId={t.id} days={t.days} />

        <div className="mt-8 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4">
          <p className="min-w-[200px] flex-1 text-sm text-muted-foreground">Costs are estimates. Open the plan in Pocketways to change stops, see live fares and add it to your calendar.</p>
          <Button variant="outline" asChild><Link href={`/guides/${t.destId}`}><BookOpen /> {t.destName} guide</Link></Button>
          <Button onClick={adoptPlan}>Use this plan</Button>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}