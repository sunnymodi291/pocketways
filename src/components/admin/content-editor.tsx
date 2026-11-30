"use client";

import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BLANK, FIELDS, fromForm, toForm, type Field, type Item, type Kind } from "./fields";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const input = "h-9 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-sm outline-none transition-colors focus:border-primary disabled:opacity-60";
const labelOf = (kind: Kind, x: Item) => String(kind === "vibe" ? x.label : x.name);
const NAMES: Record<Kind, { many: string; one: string }> = { destination: { many: "destinations", one: "destination" }, origin: { many: "home cities", one: "city" }, vibe: { many: "vibes", one: "vibe" } };

/** Pick an item on the left, edit it as a form on the right. Saved to the database after the server checks it. */
export function ContentEditor({ kind, items, onChange }: { kind: Kind; items: Item[]; onChange: (next: Item[]) => void }) {
  const fields = FIELDS[kind];
  const [id, setId] = useState<string | null>(items[0]?.id ?? null);
  const [form, setForm] = useState<Record<string, unknown>>(() => toForm(kind, items[0] ?? BLANK[kind]));
  const [json, setJson] = useState<string | null>(null); // advanced mode: the raw item
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const isNew = id === null;
  const current = items.find((x) => x.id === id) ?? null;

  const open = (x: Item) => { setId(x.id); setForm(toForm(kind, x)); setJson(null); setError(""); };
  const add = () => { setId(null); setForm(toForm(kind, BLANK[kind])); setJson(null); setError(""); };
  const set = (key: string, v: unknown) => setForm((f) => ({ ...f, [key]: v }));

  const groups = useMemo(() => {
    const m = new Map<string, Field[]>();
    for (const f of fields) m.set(f.group, [...(m.get(f.group) ?? []), f]);
    return [...m.entries()];
  }, [fields]);

  const toggleJson = () => {
    if (json === null) return setJson(JSON.stringify(fromForm(kind, form), null, 2));
    try { setForm(toForm(kind, JSON.parse(json))); setJson(null); setError(""); } catch { toast("That is not valid JSON. Check commas and quotes"); }
  };

  const save = async () => {
    let body: Item;
    try { body = json !== null ? JSON.parse(json) : fromForm(kind, form); } catch { return void toast("That is not valid JSON. Check commas and quotes"); }
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/destinations?kind=${kind}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) { setError(j.error || "Couldn't save"); return; }
      onChange(items.some((x) => x.id === body.id) ? items.map((x) => (x.id === body.id ? body : x)) : [...items, body]);
      setId(body.id);
      setForm(toForm(kind, body));
      setJson(null);
      toast(`Saved ${labelOf(kind, body)}. It is live within a few minutes.`);
    } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!current || !confirm(`Delete ${labelOf(kind, current)}? It disappears from the site.`)) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/destinations?kind=${kind}&id=${current.id}`, { method: "DELETE" });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return void toast(j.error || "Couldn't delete");
      const rest = items.filter((x) => x.id !== current.id);
      onChange(rest);
      if (rest[0]) open(rest[0]); else add();
      toast("Deleted");
    } finally { setBusy(false); }
  };

  const shown = items.filter((x) => !filter || `${labelOf(kind, x)} ${x.state ?? ""} ${x.id}`.toLowerCase().includes(filter.toLowerCase()));
  const n = NAMES[kind];

  const control = (f: Field) => {
    const v = form[f.key];
    const id2 = `f-${f.key}`;
    if (f.type === "bool")
      return <label htmlFor={id2} className="flex h-9 items-center gap-2 text-sm"><input id={id2} type="checkbox" checked={v === true} onChange={(e) => set(f.key, e.target.checked)} className="size-4 accent-[var(--color-primary)]" />{f.label}</label>;
    return (
      <div>
        <label htmlFor={id2} className="mb-1 block text-xs font-medium text-muted-foreground">{f.label}{f.required && <span className="text-bad"> *</span>}</label>
        {f.type === "select" ? (
          <select id={id2} value={String(v)} onChange={(e) => set(f.key, e.target.value)} className={input}>{f.opts!.map((o) => <option key={o}>{o}</option>)}</select>
        ) : f.type === "long" ? (
          <textarea id={id2} value={String(v)} onChange={(e) => set(f.key, e.target.value)} rows={3} className={cn(input, "h-auto py-2")} />
        ) : f.type === "lines" ? (
          <textarea id={id2} value={(v as string[]).join("\n")} onChange={(e) => set(f.key, e.target.value.split("\n"))} rows={4} className={cn(input, "h-auto py-2")} />
        ) : f.type === "multi" ? (
          <div className="flex flex-wrap gap-1.5">
            {f.opts!.map((o) => { const on = (v as string[]).includes(o); return (
              <button key={o} type="button" aria-pressed={on} onClick={() => set(f.key, on ? (v as string[]).filter((x) => x !== o) : [...(v as string[]), o])}
                className={cn("h-8 rounded-full border px-3 text-xs font-medium transition-colors", on ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary")}>{o}</button>); })}
          </div>
        ) : f.type === "months" ? (
          <div className="flex flex-wrap gap-1.5">
            {MONTHS.map((m, i) => { const on = (v as number[]).includes(i + 1); return (
              <button key={m} type="button" aria-pressed={on} onClick={() => set(f.key, on ? (v as number[]).filter((x) => x !== i + 1) : [...(v as number[]), i + 1])}
                className={cn("h-8 w-11 rounded-lg border text-xs font-medium transition-colors", on ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary")}>{m}</button>); })}
          </div>
        ) : (
          <input id={id2} type={f.type === "text" ? "text" : "number"} step="any" inputMode={f.type === "text" ? undefined : "decimal"} value={String(v)}
            disabled={f.key === "id" && !isNew} onChange={(e) => set(f.key, e.target.value)} className={input} />
        )}
        {f.hint && <span className="mt-1 block text-[11px] text-muted-foreground">{f.hint}</span>}
      </div>
    );
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <aside className="rounded-xl border border-line bg-surface">
        <div className="flex items-center gap-2 border-b border-line p-2">
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search" aria-label={`Search ${n.many}`} className={cn(input, "flex-1")} />
          <Button type="button" size="icon-sm" variant="outline" onClick={add} aria-label={`New ${n.one}`}><Plus /></Button>
        </div>
        <ul className="max-h-[70vh] overflow-y-auto p-1">
          {shown.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => open(x)}
                className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-surface-2", x.id === id && "bg-surface-2 font-medium text-primary")}>
                <span aria-hidden>{String(x.emoji ?? x.icon ?? "")}</span>
                <span className="min-w-0 flex-1 truncate">{labelOf(kind, x)}</span>
                <span className="text-xs text-muted-foreground">{String(x.state ?? x.iata ?? "")}</span>
              </button>
            </li>
          ))}
          {!shown.length && <li className="p-3 text-sm text-muted-foreground">Nothing here yet. Use + to add a {n.one}.</li>}
        </ul>
      </aside>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{isNew ? `New ${n.one}` : `Editing ${current ? labelOf(kind, current) : ""}`}</h2>
          <button type="button" onClick={toggleJson} className="text-xs font-medium text-primary hover:underline">{json === null ? "Edit as JSON" : "Back to the form"}</button>
        </div>
        {json !== null ? (
          <textarea aria-label="Item as JSON" value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false}
            className="h-[55vh] w-full resize-y rounded-lg border border-line bg-surface-2 p-3 font-mono text-xs leading-relaxed outline-none focus:border-primary" />
        ) : (
          <div className="space-y-5">
            {groups.map(([title, list]) => (
              <fieldset key={title}>
                <legend className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</legend>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((f) => (
                    <div key={f.key} className={cn((f.wide || f.type === "months" || f.type === "multi" || f.type === "long") && "sm:col-span-2 xl:col-span-3", f.type === "lines" && "xl:col-span-1")}>{control(f)}</div>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        )}
        {error && <p role="alert" className="mt-3 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button type="button" onClick={save} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Save</Button>
          {current && <Button type="button" variant="outline" onClick={remove} disabled={busy} className="text-bad"><Trash2 /> Delete</Button>}
        </div>
      </section>
    </div>
  );
}