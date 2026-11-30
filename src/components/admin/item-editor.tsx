"use client";

import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, Loader2, Plus, Save, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { PlaceCandidate, Suggestion } from "@/lib/place-suggest";
import { cn } from "@/lib/utils";
import { ORIGINS } from "@/lib/catalog-store";
import { DISH_KINDS, dishCoverage, fillMissingDishes } from "@/lib/dishes";
import { dishType, evaluate, guideState } from "@/lib/engine";
import type { Destination } from "@/lib/types";
import { BLANK, FIELDS, SECTION_NOTE, TAB, TAB_NOTE, fromForm, gaps, toForm, type Field, type Item, type Kind } from "./fields";
import { ListEditor } from "./list-editor";
import { regionOf } from "./region";
import { AnimatedTabs } from "@/components/animated-tabs";
import { Switch } from "@/components/ui/switch";
import { Dropdown } from "@/components/kit";
import { PlaceFinder } from "./place-finder";
import type { Prefill } from "./trending";
import { Badge, ConfirmDialog, MonthStrip } from "./ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const input = "h-10 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none transition-colors focus:border-primary disabled:opacity-60";
const WHAT: Record<Kind, string> = { destination: "destination", origin: "city", vibe: "vibe" };
export const labelOf = (kind: Kind, x: Item) => String(kind === "vibe" ? x.label : x.name);

type Props = { kind: Kind; item: Item | null; prefill?: Prefill; vibeIds?: string[]; taken: string[]; onSaved: (item: Item) => void; /** editors: the change was sent for approval */ approval?: boolean; onSubmitted?: () => void; onDeleted: (id: string) => void; onClose: () => void; registerDirty: (d: boolean) => void; requestClose: () => void };

/** The form for one destination, city or vibe. For a new destination or city it starts by finding the place. */
export function ItemEditor({ kind, item, prefill, vibeIds = [], taken, onSaved, approval = false, onSubmitted, onDeleted, registerDirty, requestClose }: Props) {
  const fields = FIELDS[kind];
  const isNew = item === null;
  const [step, setStep] = useState<"find" | "auto" | "form">(isNew && kind !== "vibe" ? (prefill ? "auto" : "find") : "form");
  const [form, setForm] = useState<Record<string, unknown>>(() => toForm(kind, item ?? BLANK[kind]));
  const [auto, setAuto] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [finding, setFinding] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [eatFocus, setEatFocus] = useState<{ row: number; n: number } | undefined>();
  const [eatHints, setEatHints] = useState<Record<number, string>>({});
  const [suggesting, setSuggesting] = useState(false);
  const tabs = useMemo(() => [...new Set(fields.map((f) => f.group))], [fields]);
  const [tab, setTab] = useState(tabs[0]);

  const initial = useMemo(() => JSON.stringify(fromForm(kind, toForm(kind, item ?? BLANK[kind]))), [kind, item]);
  const current = fromForm(kind, form);
  const dirty = JSON.stringify(current) !== initial;
  useEffect(() => registerDirty(dirty && step === "form"), [dirty, step, registerDirty]);

  // always the latest values, for work that finishes later (the AI takes a few seconds)
  const formRef = useRef(form); formRef.current = form;
  const autoRef = useRef(auto); autoRef.current = auto;
  const isEmpty = (v: unknown) => v === "" || v === false || v == null || (Array.isArray(v) && v.length === 0);
  /** Puts values into the form. Without `force`, only fields that are empty or still hold something filled for you; what the admin typed is kept. */
  const apply = (fill: Record<string, unknown>, force = false) => {
    const next = { ...formRef.current };
    const done = new Set(autoRef.current);
    for (const [k, v] of Object.entries(fill)) {
      if (force || isEmpty(next[k]) || done.has(k)) { next[k] = v; done.add(k); }
    }
    formRef.current = next; autoRef.current = done;
    setForm(next); setAuto(done);
  };
  const set = (key: string, v: unknown) => {
    setForm((f) => ({ ...f, [key]: v }));
    setAuto((a) => { if (!a.has(key)) return a; const n = new Set(a); n.delete(key); return n; });
  };
  /** how many entries a required field has, or whether it is filled in */
  const filled = (f: Field) => {
    const v = form[f.key];
    if (f.type === "lines") return ((v as string[]) ?? []).filter((s) => s.trim()).length;
    if (f.type === "multi" || f.type === "months") return ((v as unknown[]) ?? []).length;
    return String(v ?? "").trim() === "" ? 0 : 1;
  };
  const eatCoverage = () => dishCoverage((form.eat as string[]) ?? []);
  const missing = (f: Field) => !!f.required && f.type !== "bool" && f.type !== "select" && (filled(f) < (f.min ?? 1) || (f.key === "eat" && !eatCoverage().ok));
  const need = (f: Field) => (f.key === "eat" && filled(f) >= (f.min ?? 1) ? `Add at least one ${eatCoverage().missing.map((m) => DISH_KINDS.find((k) => k.id === m)!.short).join(", one ")} dish` : f.type === "lines" ? `Add at least ${f.min ?? 1}` : f.type === "multi" || f.type === "months" ? "Pick at least one" : "This is needed");
  const tabMissing = (t: string) => fields.some((f) => f.group === t && missing(f));

  /** Asks the AI to write the guide and costs for the place in the form, and fills what is still empty. */
  const draft = async (p: { name: string; state?: string; country?: string; intl: boolean; lat?: number; lng?: number }) => {
    setDrafting(true);
    try {
      const r = await fetch("/api/admin/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
      const j = (await r.json().catch(() => ({}))) as { fill?: Record<string, unknown>; notes?: string[]; error?: string };
      if (!r.ok || !j.fill) { setNotes((n) => [...n, j.error || "The guide could not be written automatically. Fill it in yourself."]); return; }
      apply(j.fill);
      setNotes((n) => [...n, "The guide, plan ideas and costs were drafted by AI. Please read them before saving.", ...(j.notes ?? [])]);
    } finally { setDrafting(false); }
  };
  const draftFromForm = () => {
    const f = formRef.current;
    if (!String(f.name ?? "").trim()) return void toast("Add the name first");
    void draft({ name: String(f.name), state: String(f.state ?? "") || undefined, country: String(f.country ?? "") || undefined, intl: f.intl === true, lat: f.lat !== "" ? Number(f.lat) : undefined, lng: f.lng !== "" ? Number(f.lng) : undefined });
  };

  const pick = async (place: PlaceCandidate): Promise<boolean> => {
    setFinding(true);
    try {
      const r = await fetch("/api/admin/place", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, place }) });
      const j = (await r.json().catch(() => ({}))) as Suggestion & { error?: string };
      if (!r.ok) { toast(j.error || "Couldn't look that place up. You can enter the details yourself."); return false; }
      apply(j.fill, true);
      setNotes(j.notes);
      setStep("form");
      if (kind === "destination") { // the AI works while the admin looks at the form
        const intl = j.fill.intl === true;
        void draft({ name: String(j.fill.name), state: String(j.fill.state ?? ""), country: intl ? String(j.fill.country ?? "") : "India", intl, lat: Number(j.fill.lat), lng: Number(j.fill.lng) });
      }
      return true;
    } finally { setFinding(false); }
  };

  // opened from "trending": find the place ourselves and carry on, so one click starts a full draft
  useEffect(() => {
    if (step !== "auto" || !prefill) return;
    let live = true;
    (async () => {
      const r = await fetch(`/api/admin/place?q=${encodeURIComponent(prefill.name)}`).catch(() => null);
      const j = r?.ok ? ((await r.json().catch(() => ({}))) as { places?: PlaceCandidate[] }) : {};
      const found = j.places?.find((p) => prefill.countryCode && p.countryCode === prefill.countryCode) ?? j.places?.[0];
      if (!live) return;
      if (!found || !(await pick(found))) setStep("find");
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setTried(true);
    const firstBad = fields.find(missing);
    if (firstBad) { setTab(firstBad.group); return void toast(`Can't save yet: “${firstBad.label}” is needed (${need(firstBad).toLowerCase()})`); }
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/destinations?kind=${kind}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(current) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; pending?: boolean };
      if (!r.ok) { setError(j.error || "Couldn't save"); return; }
      if (j.pending) { // an editor: it waits for an admin, so the live list stays as it is
        toast(`Sent ${labelOf(kind, current)} for approval. It shows in the app once an admin approves it.`);
        onSubmitted?.();
        return;
      }
      toast(`Saved ${labelOf(kind, current)}. It goes live on the site within a few minutes.`);
      onSaved(current);
    } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!item) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/destinations?kind=${kind}&id=${item.id}`, { method: "DELETE" });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) { setConfirmDelete(false); return void toast(j.error || "Couldn't delete"); }
      toast("Deleted");
      onDeleted(item.id);
    } finally { setBusy(false); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (step === "form" && !busy) void save(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (step === "auto") return <div className="grid flex-1 place-items-center p-8 text-center"><div><Loader2 className="mx-auto size-6 animate-spin text-primary" /><p className="mt-3 text-sm text-muted-foreground">Looking up {prefill?.name} and getting it ready…</p></div></div>;
  if (step === "find") return <PlaceFinder what={WHAT[kind]} busy={finding} initialQuery={prefill?.name} onPick={(p) => void pick(p)} onSkip={() => setStep("form")} />;

  const control = (f: Field) => {
    const v = form[f.key];
    const id = `f-${f.key}`;
    const bad = tried && missing(f);
    const badge = auto.has(f.key) ? <Badge tone="primary" className="ml-2"><Sparkles className="mr-1 size-3" />Filled for you</Badge> : null;
    // vibes are picked from the ones that exist; anything already on the place stays visible so it can be removed
    const opts = f.key === "tags" ? [...new Set([...vibeIds, ...((v as string[]) ?? [])])] : f.opts;
    if (f.ui === "kids") {
      const val = form.kids === true ? "yes" : form.noKids === true ? "no" : "none";
      const choose = (x: string) => { set("kids", x === "yes"); set("noKids", x === "no"); };
      const KIDS: [string, string][] = [["yes", "Good for kids"], ["none", "No special note"], ["no", "Not for young kids"]];
      return (
        <div>
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{f.label}</span>
          <div role="radiogroup" aria-label={f.label} className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-surface-2/50 p-1">
            {KIDS.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={val === k} onClick={() => choose(k)}
                className={cn("h-8 rounded-lg px-3 text-xs font-medium transition-colors", val === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{label}</button>
            ))}
          </div>
          <span className="mt-1.5 block text-[11px] text-muted-foreground">
            {val === "yes" ? "Shown as kid-friendly on the guide page." : val === "no" ? "Hidden when someone travels with kids, and a 'rest a day to acclimatise' tip is shown. Use it for high places." : "Shown as 'fine for older kids'."}
          </span>
        </div>
      );
    }
    if (f.type === "bool" && f.desc)
      return (
        <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 transition-colors hover:border-primary/60">
          <Switch id={id} checked={v === true} onCheckedChange={(c) => set(f.key, c)} className="mt-0.5" />
          <span className="min-w-0"><b className="block text-sm font-medium">{f.label}</b><span className="mt-0.5 block text-xs text-muted-foreground">{f.desc}</span></span>
        </label>
      );
    if (f.type === "bool")
      return <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm"><input id={id} type="checkbox" checked={v === true} onChange={(e) => set(f.key, e.target.checked)} className="size-4 accent-[var(--color-primary)]" />{f.label}{badge}</label>;
    return (
      <div>
        <label htmlFor={id} className="mb-1.5 flex items-center text-xs font-medium text-muted-foreground">{f.label}{f.required && <span className="ml-0.5 text-bad">*</span>}{badge}</label>
        {f.type === "select" ? (
          <Dropdown label={f.label} value={String(v)} onChange={(x) => set(f.key, x)} options={f.opts!.map((o) => ({ v: o, label: f.optLabels?.[o] ?? o }))} triggerClassName="h-10 bg-surface-2" />
        ) : f.type === "nnumber" ? (
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <input id={id} type="number" min={0} step="any" inputMode="decimal" value={String(v)} disabled={v === ""} onChange={(e) => set(f.key, e.target.value)} className={cn(input, "pr-10")} />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">{f.unit}</span>
            </div>
            <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground"><input type="checkbox" checked={v === ""} onChange={(e) => set(f.key, e.target.checked ? "" : "0")} className="size-4 accent-[var(--color-primary)]" />Not possible</label>
          </div>
        ) : f.type === "long" ? (
          <>
            <textarea id={id} value={String(v)} onChange={(e) => set(f.key, e.target.value)} rows={3} placeholder={f.placeholder} aria-invalid={bad} className={cn(input, "h-auto py-2", bad && "border-bad")} />
            {f.key === "desc" && <span className={cn("mt-1 block text-right text-[11px] tabular-nums", String(v).length > 140 ? "text-warn" : "text-muted-foreground")}>{String(v).length} / 140</span>}
          </>
        ) : f.type === "lines" ? (
          <>
            {f.key === "eat" && foodChecklist}
            <ListEditor id={id} value={v as string[]} onChange={(n) => set(f.key, n)} placeholder={f.placeholder} rec={f.key === "eat" ? undefined : f.rec} bad={bad} badge={f.key === "eat" ? dishBadge : undefined}
              focusToken={f.key === "eat" ? eatFocus : undefined} rowPlaceholders={f.key === "eat" ? eatHints : undefined} />
          </>
        ) : f.type === "multi" ? (
          <div className="flex flex-wrap gap-1.5">
            {opts!.map((o) => {
              // for travel options, nothing chosen means every option is offered, so show them all on
              const all = f.key === "modes";
              const cur = all && !(v as string[]).length ? opts! : (v as string[]);
              const on = cur.includes(o);
              const toggle = () => {
                const next = on ? cur.filter((x) => x !== o) : [...cur, o];
                if (all) { if (!next.length) return void toast("Keep at least one way of getting there"); set(f.key, next.length === opts!.length ? [] : next); }
                else set(f.key, next);
              };
              return (
              <button key={o} type="button" aria-pressed={on} onClick={toggle}
                className={cn("h-8 rounded-full border px-3.5 text-xs font-medium capitalize transition-colors", on ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary")}>{o}</button>); })}
          </div>
        ) : f.type === "months" ? (
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {MONTHS.map((m, i) => { const on = (v as number[]).includes(i + 1); return (
              <button key={m} type="button" aria-pressed={on} onClick={() => set(f.key, on ? (v as number[]).filter((x) => x !== i + 1) : [...(v as number[]), i + 1])}
                className={cn("h-9 rounded-lg border text-xs font-medium transition-colors", on ? (f.key === "avoid" ? "border-bad bg-bad/10 text-bad" : "border-good bg-good/10 text-good") : "border-line text-muted-foreground hover:border-primary")}>{m}</button>); })}
          </div>
        ) : (
          <div className="relative">
            <input id={id} type={f.type === "text" ? "text" : "number"} step="any" inputMode={f.type === "text" ? undefined : "decimal"} value={String(v)} placeholder={f.type === "text" ? f.placeholder : undefined}
              disabled={f.key === "id" && !isNew} aria-invalid={bad} maxLength={f.key === "iata" ? 3 : undefined} onChange={(e) => set(f.key, f.key === "iata" ? e.target.value.toUpperCase().replace(/[^A-Z]/g, "") : e.target.value)} className={cn(input, bad && "border-bad", f.unit && "pr-12")} />
            {f.unit && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">{f.unit}</span>}
          </div>
        )}
        {bad && <span role="alert" className="mt-1 block text-[11px] text-bad">{need(f)}</span>}
        {!bad && f.hint && <span className="mt-1 block text-[11px] text-muted-foreground">{f.hint}</span>}
        {f.key === "id" && kind === "destination" && <span className="mt-1 block text-[11px] text-muted-foreground">Its link will be <code className="rounded bg-surface-2 px-1">/guides/{String(v) || "…"}</code></span>}
      </div>
    );
  };

  const perDay = kind === "destination" ? Math.round(Number(form.stay || 0) / 2 + Number(form.food || 0) + Number(form.act || 0)) : 0;
  const gapList = gaps(kind, current);
  const DISH: Record<string, [string, "good" | "bad" | "warn" | "muted"]> = { veg: ["Veg", "good"], nonveg: ["Non-veg", "bad"], both: ["Veg + non-veg", "muted"], snack: ["Sweet, snack or drink", "muted"] };
  const dishBadge = (text: string) => { const [label, tone] = DISH[dishType(text)]; return <Badge tone={tone}>{label}</Badge>; };
  const dishes = ((form.eat as string[]) ?? []).filter((s) => s.trim());
  const cov = dishCoverage(dishes);
  /** Adds an empty row to the dishes, with an example for the kind being asked for. */
  const addDish = (kind: (typeof DISH_KINDS)[number]) => {
    const next = [...((form.eat as string[]) ?? []).filter((s) => s.trim()), ""];
    set("eat", next);
    setEatHints((h) => ({ ...h, [next.length - 1]: `For example: ${kind.example}` }));
    setEatFocus((f) => ({ row: next.length - 1, n: (f?.n ?? 0) + 1 }));
  };
  const suggestDishes = async () => {
    const f = formRef.current;
    if (!String(f.name ?? "").trim()) return void toast("Add the name first");
    setSuggesting(true);
    try {
      const r = await fetch("/api/admin/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: String(f.name), state: String(f.state ?? "") || undefined, country: String(f.country ?? "") || undefined, intl: f.intl === true }) });
      const j = (await r.json().catch(() => ({}))) as { fill?: { eat?: string[] }; error?: string };
      if (!r.ok || !j.fill) return void toast(j.error || "Couldn''t get suggestions. Add the dishes yourself.");
      const have = ((formRef.current.eat as string[]) ?? []).filter((s) => s.trim());
      const add = fillMissingDishes(have, j.fill.eat ?? []);
      if (!add.length) return void toast("The AI had nothing new for the missing kinds. Add one yourself.");
      set("eat", [...have, ...add]);
      toast(`Added ${add.length} dish${add.length > 1 ? "es" : ""}: ${add.join(", ")}`);
    } finally { setSuggesting(false); }
  };
  const foodChecklist = (
    <div className="mb-3 rounded-xl border border-line bg-surface-2/40 p-3">
      <p className="mb-2 text-xs text-muted-foreground">Every place needs <b className="text-foreground">1 or 2 of each</b> of these, so every meal can offer a veg and a non-veg choice and a treat. More dishes are welcome too.</p>
      <div className="flex flex-wrap gap-2">
        {DISH_KINDS.map((k) => {
          const n = cov.count[k.id];
          const ok = n > 0;
          return (
            <button key={k.id} type="button" onClick={() => addDish(k)} title={ok ? `Add another ${k.short} dish` : `Add a ${k.short} dish`}
              className={cn("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors", ok ? "border-good/50 bg-good/10 text-good hover:border-good" : "border-warn/60 bg-warn/10 text-warn hover:border-warn")}>
              {ok ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
              {k.label}: {n}{!ok && " · add 1"}{n > 2 && " · plenty"}
            </button>
          );
        })}
        {kind === "destination" && !cov.ok && (
          <Button type="button" size="sm" variant="outline" onClick={suggestDishes} disabled={suggesting}>{suggesting ? <Loader2 className="animate-spin" /> : <Wand2 />} Suggest the missing ones</Button>
        )}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">Momos-style dishes that are served both ways count as veg and non-veg. Each dish is labelled as the app will read it.</p>
    </div>
  );
  const shown = (f: Field) => !f.showIf || f.showIf(form);
  const inTab = fields.filter((f) => f.group === tab && shown(f));
  const main = inTab.filter((f) => !f.advanced);
  const more = inTab.filter((f) => f.advanced);
  const sections = [...new Set(main.map((f) => f.section ?? ""))];
  const hasValue = (f: Field) => { const v = form[f.key]; return f.type === "bool" ? v === true : Array.isArray(v) ? v.some((x) => String(x).trim()) : String(v ?? "").trim() !== ""; };
  const tabIndex = tabs.indexOf(tab);
  const tabHasRequired = (t: string) => fields.some((f) => f.group === t && f.required && shown(f));

  /** A quick check on the costs: what a 4-day trip would come to with these numbers. */
  const costCheck = (() => {
    if (kind !== "destination" || !ORIGINS[0]) return null;
    try {
      const d = fromForm("destination", form) as unknown as Destination;
      if (![d.stay, d.food, d.act, d.local].every((n) => n > 0)) return null;
      const ev = evaluate(guideState({ from: ORIGINS[0].id, days: 4, month: d.best?.[0] ?? 12 }), d);
      const total = Math.round(ev.cost.total);
      return Number.isFinite(total) && total > 0 ? { total, from: ORIGINS[0].name } : null;
    } catch { return null; }
  })();

  const aiBanner = (text: string) => (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2/50 p-3">
      <p className="min-w-[220px] flex-1 text-xs text-muted-foreground">{text}</p>
      <Button type="button" size="sm" variant="outline" onClick={draftFromForm} disabled={drafting} title="Fills only what is still empty. Anything you typed is kept.">{drafting ? <Loader2 className="animate-spin" /> : <Wand2 />} Write with AI</Button>
    </div>
  );
  const grid = (list: Field[]) => (
    <div className="grid gap-4 sm:grid-cols-2">
      {list.map((f) => (
        <div key={f.key} className={cn((f.wide || f.type === "months" || f.type === "long" || f.type === "multi" || f.type === "lines" || f.ui === "kids" || (f.type === "bool" && f.desc)) && "sm:col-span-2")}>{control(f)}</div>
      ))}
    </div>
  );

  // what is on the current step: what it is for, its fields, optional extras, and Back / Next
  const body = (
    <>
      {kind === "destination" && tab === TAB.costs ? aiBanner(`${TAB_NOTE[tab]} Not sure? Let AI suggest them.`)
        : kind === "destination" && tab === TAB.guide ? aiBanner(`${TAB_NOTE[tab]} Items marked * are needed to save.`)
        : TAB_NOTE[tab] && kind === "destination" && <p className="mb-5 text-xs text-muted-foreground">{TAB_NOTE[tab]}</p>}
      {sections.map((s) => (
        <fieldset key={s || "main"} className="mb-6">
          {s && (
            <legend className="mb-3 w-full">
              <span className="block text-sm font-semibold text-foreground">{s}</span>
              {SECTION_NOTE[s] && <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{SECTION_NOTE[s]}</span>}
            </legend>
          )}
          {grid(main.filter((f) => (f.section ?? "") === s))}
        </fieldset>
      ))}
      {tab === TAB.costs && costCheck && (
        <p className="mb-6 rounded-xl border border-line bg-surface-2/50 p-3 text-xs text-muted-foreground">
          <b className="text-foreground">Quick check:</b> with these numbers, a 4-day trip from {costCheck.from} for 2 people on a budget would cost about <b className="text-foreground tabular-nums">₹{costCheck.total.toLocaleString("en-IN")}</b> each. Does that look right for this place?
        </p>
      )}
      {more.length > 0 && (
        <details open={more.some(hasValue)} className="group mb-6 rounded-xl border border-line">
          <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            <span>More options <span className="text-xs font-normal">(optional)</span></span>
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-5 border-t border-line p-4">
            {[...new Set(more.map((f) => f.section ?? ""))].map((s) => (
              <fieldset key={s || "extra"}>
                {s && (
                  <legend className="mb-2 w-full">
                    <span className="block text-sm font-semibold text-foreground">{s}</span>
                    {SECTION_NOTE[s] && <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{SECTION_NOTE[s]}</span>}
                  </legend>
                )}
                {grid(more.filter((f) => (f.section ?? "") === s))}
              </fieldset>
            ))}
          </div>
        </details>
      )}
      {error && <p role="alert" className="mt-4 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
      {tabs.length > 1 && (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-4">
          {tabIndex > 0 ? <Button type="button" variant="ghost" onClick={() => setTab(tabs[tabIndex - 1])}><ArrowLeft /> Back</Button> : <span />}
          {tabIndex < tabs.length - 1 && <Button type="button" variant="outline" onClick={() => setTab(tabs[tabIndex + 1])}>Next: {tabs[tabIndex + 1]} <ArrowRight /></Button>}
        </div>
      )}
    </>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* preview: how this shows up */}
      <div className="border-b border-line px-6 py-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0">
            <b className="block truncate text-base font-semibold">{labelOf(kind, current) || `New ${WHAT[kind]}`}</b>
            <span className="block truncate text-xs text-muted-foreground">
              {kind === "destination" ? regionOf(current) || "Region not set" : kind === "origin" ? (current.iata ? `Airport ${current.iata}` : "No airport code") : "Filter chip"}
            </span>
          </div>
          {kind === "destination" && (
            <>
              <MonthStrip best={current.best} avoid={current.avoid} />
              <span className="text-xs text-muted-foreground">about <b className="text-foreground tabular-nums">₹{perDay.toLocaleString("en-IN")}</b> per person a day</span>
            </>
          )}
          <span className="ml-auto flex items-center gap-2">
            {dirty && <Badge tone="warn">Unsaved changes</Badge>}
          </span>
        </div>
        {drafting && (
          <p role="status" className="mt-3 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-xs"><Loader2 className="size-3.5 animate-spin text-primary" />Writing the guide, plan ideas and costs with AI. You can keep editing meanwhile.</p>
        )}
        {notes.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-lg bg-primary/10 px-3 py-2 text-xs text-foreground">
            {notes.map((n) => <li key={n} className="flex gap-2"><Sparkles className="mt-0.5 size-3 shrink-0 text-primary" />{n}</li>)}
          </ul>
        )}
        {!isNew && gapList.length > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-warn/10 px-3 py-2 text-xs"><AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warn" /><span>Could be better: {gapList.join(", ")}.</span></p>
        )}
      </div>

      {tabs.length > 1 ? (
        <AnimatedTabs tabs={tabs.map((x) => ({ id: x, label: x, alert: tried && tabMissing(x), done: tabHasRequired(x) && !tabMissing(x) }))} value={tab} onChange={setTab} label={`${WHAT[kind]} sections`} panelClassName="px-6 py-5">
          {body}
        </AnimatedTabs>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {body}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-6 py-3">
        <Button type="button" onClick={save} disabled={busy || (!isNew && !dirty)}>{busy ? <Loader2 className="animate-spin" /> : <Save />} {approval ? "Send for approval" : isNew ? "Add" : "Save changes"}</Button>
        <Button type="button" variant="outline" onClick={requestClose} disabled={busy}>Cancel</Button>
        <span className="hidden text-xs text-muted-foreground sm:inline">or press Ctrl+S</span>
        {item && !approval && <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)} disabled={busy} className="ml-auto text-bad hover:text-bad"><Trash2 /> Delete</Button>}
      </div>
      <ConfirmDialog open={confirmDelete} busy={busy} title={`Delete ${item ? labelOf(kind, item) : ""}?`}
        text="It disappears from the site straight away. This can't be undone, but you can add it again."
        confirmLabel="Delete" onConfirm={remove} onCancel={() => setConfirmDelete(false)} />
    </div>
  );
}