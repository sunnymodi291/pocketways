"use client";

import { Loader2, Plus, RefreshCw, TrendingUp, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Trend } from "@/lib/ai-draft";
import { EmptyState } from "./ui";

export type Prefill = { name: string; countryCode?: string };
const DISMISSED = "tw-admin-dismissed-trends";
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

/** Trending destinations that are not in the catalog yet. Ones you dismiss stay hidden on this device. */
export function useTrending(existingNames: string[]) {
  const [trends, setTrends] = useState<Trend[] | null>(null);
  const [configured, setConfigured] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => { // eslint-disable-line react-hooks/set-state-in-effect
    try { setDismissed(JSON.parse(localStorage.getItem(DISMISSED) || "[]")); } catch { /* ignore */ }
  }, []);
  const load = useCallback((refresh = false) => {
    setLoading(true);
    setError("");
    fetch(`/api/admin/trending${refresh ? "?refresh=1" : ""}`)
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Couldn't load trending places"); return j as { configured: boolean; trends: Trend[] }; })
      .then((j) => { setConfigured(j.configured); setTrends(j.trends); })
      .catch((e: Error) => { setError(e.message); setTrends((t) => t ?? []); })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => load(), [load]);

  const have = useMemo(() => new Set(existingNames.map(norm)), [existingNames]);
  const visible = useMemo(() => (trends ?? []).filter((t) => !have.has(norm(t.name)) && !dismissed.includes(norm(t.name))), [trends, have, dismissed]);
  const dismiss = (t: Trend) => {
    const next = [...dismissed, norm(t.name)];
    setDismissed(next);
    try { localStorage.setItem(DISMISSED, JSON.stringify(next)); } catch { /* ignore */ }
  };
  return { visible, loaded: trends !== null, configured, error, loading, refresh: () => load(true), dismiss };
}
export type Trending = ReturnType<typeof useTrending>;

function Card({ t, onAdd, onDismiss }: { t: Trend; onAdd: () => void; onDismiss: () => void }) {
  return (
    <li className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><TrendingUp className="size-4" /></span>
      <span className="min-w-0 flex-1">
        <b className="block text-sm font-semibold">{t.name}<span className="ml-1.5 text-xs font-normal text-muted-foreground">{[t.region, t.countryCode && t.countryCode !== "IN" ? t.countryCode : ""].filter(Boolean).join(", ")}</span></b>
        {t.why && <span className="mt-0.5 block text-xs text-muted-foreground">{t.why}</span>}
        {t.season && <span className="mt-0.5 block text-[11px] text-muted-foreground">Best: {t.season}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <Button type="button" size="sm" onClick={onAdd}><Plus /> Add</Button>
        <button type="button" onClick={onDismiss} aria-label={`Hide ${t.name}`} title="Not now" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-foreground"><X className="size-4" /></button>
      </span>
    </li>
  );
}

/** The full list, as its own page. */
export function TrendingSection({ tr, onAdd }: { tr: Trending; onAdd: (p: Prefill) => void }) {
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-xl text-sm text-muted-foreground">Places Indian travellers are heading to around now that are not in the app yet. Add one and the location, season, costs and guide are filled in for you to review.</p>
        <Button type="button" variant="outline" size="sm" onClick={tr.refresh} disabled={tr.loading}>{tr.loading ? <Loader2 className="animate-spin" /> : <RefreshCw />} Refresh</Button>
      </div>
      {!tr.configured ? (
        <EmptyState icon={TrendingUp} title="Turn on AI to see trending places" text="Add GROQ_API_KEY (a free key from console.groq.com) to your settings, then reload this page." />
      ) : !tr.loaded ? (
        <div className="space-y-2"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
      ) : tr.error && !tr.visible.length ? (
        <EmptyState icon={TrendingUp} title="Couldn't load trending places" text={tr.error} action={<Button type="button" variant="outline" onClick={tr.refresh}>Try again</Button>} />
      ) : !tr.visible.length ? (
        <EmptyState icon={TrendingUp} title="You have them all" text="No trending places are missing right now. Check again later." />
      ) : (
        <ul className="grid gap-2 lg:grid-cols-2">{tr.visible.map((t) => <Card key={t.name} t={t} onAdd={() => onAdd({ name: t.name, countryCode: t.countryCode })} onDismiss={() => tr.dismiss(t)} />)}</ul>
      )}
    </div>
  );
}

/** A short version for the overview: the first few, with a link to all. */
export function TrendingPreview({ tr, onAdd, onAll }: { tr: Trending; onAdd: (p: Prefill) => void; onAll: () => void }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><TrendingUp className="size-4 text-primary" /> Trending places to add</h3>
        {tr.configured && tr.visible.length > 3 && <button type="button" onClick={onAll} className="text-xs font-medium text-primary hover:underline">See all {tr.visible.length}</button>}
      </div>
      {!tr.configured ? (
        <p className="mt-3 text-sm text-muted-foreground">Add a GROQ_API_KEY to see which places travellers want that you do not cover yet.</p>
      ) : !tr.loaded ? (
        <div className="mt-3 space-y-2"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>
      ) : !tr.visible.length ? (
        <p className="mt-3 text-sm text-muted-foreground">{tr.error || "You cover everything that is trending right now."}</p>
      ) : (
        <ul className="mt-3 space-y-2">{tr.visible.slice(0, 3).map((t) => <Card key={t.name} t={t} onAdd={() => onAdd({ name: t.name, countryCode: t.countryCode })} onDismiss={() => tr.dismiss(t)} />)}</ul>
      )}
    </section>
  );
}