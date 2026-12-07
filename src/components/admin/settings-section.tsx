"use client";

import { Gauge, Globe, Loader2, Mail, RotateCcw, Send, ToggleRight } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { SETTING_DEFS, defOf, type SettingDef, type SettingKey, type Settings } from "@/lib/settings-defs";
import { cn } from "@/lib/utils";
import { Badge, ConfirmDialog } from "./ui";

interface Usage { day: string; limit: number; today: { sent: number; failed: number; byKind: Record<string, number> }; history: { day: string; sent: number; failed: number }[] }
interface Loaded { settings: Settings; email: { configured: boolean; sender: string | null }; usage: Usage }
type Value = boolean | number | string;
type Save = (key: SettingKey, value: Value) => Promise<boolean>;

const input = "h-9 rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-primary disabled:opacity-60";

function Shell({ def, disabled, children }: { def: SettingDef; disabled?: boolean; children: React.ReactNode }) {
  return (
    <li className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3.5", disabled && "opacity-60")}>
      <div className="min-w-0 flex-1 basis-40">
        <label htmlFor={def.key} className="text-sm font-medium">{def.label}</label>
        <p className="mt-0.5 text-xs text-muted-foreground">{def.blurb}</p>
      </div>
      {children}
    </li>
  );
}

function BoolRow({ def, on, disabled, busy, onChange }: { def: Extract<SettingDef, { kind: "bool" }>; on: boolean; disabled?: boolean; busy: boolean; onChange: (v: boolean) => void }) {
  return (
    <Shell def={def} disabled={disabled}>
      <span className="flex shrink-0 items-center gap-2 pt-0.5">
        {busy && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
        <Switch id={def.key} checked={on} disabled={busy} onCheckedChange={onChange} aria-label={def.label} />
      </span>
    </Shell>
  );
}

/** A whole number within its range. Saved when you leave the box or press Enter. */
function NumberRow({ def, value, busy, save }: { def: Extract<SettingDef, { kind: "number" }>; value: number; busy: boolean; save: Save }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = async () => {
    const n = Number(draft);
    if (draft.trim() === "" || !Number.isInteger(n) || n < def.min || n > def.max) {
      toast(`${def.label}: enter a whole number from ${def.min} to ${def.max}`);
      return void setDraft(String(value));
    }
    if (n !== value) await save(def.key as SettingKey, n);
  };
  return (
    <Shell def={def}>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="flex items-center gap-2">
          {busy && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
          <input id={def.key} type="number" inputMode="numeric" min={def.min} max={def.max} step={1} value={draft} disabled={busy}
            onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className={cn(input, "w-24 text-right tabular-nums")} />
        </span>
        <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
          {def.min}–{def.max}
          {value !== def.default && (
            <button type="button" onClick={() => save(def.key as SettingKey, def.default)} disabled={busy} className="inline-flex items-center gap-1 text-primary hover:underline"><RotateCcw className="size-3" /> Back to {def.default}</button>
          )}
        </span>
      </span>
    </Shell>
  );
}

/** Short text. Saved when you leave the box. */
function TextRow({ def, value, busy, save }: { def: Extract<SettingDef, { kind: "text" }>; value: string; busy: boolean; save: Save }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <Shell def={def}>
      <span className="flex w-full flex-col gap-1 sm:w-80">
        <textarea id={def.key} rows={3} maxLength={def.max} value={draft} disabled={busy} placeholder={def.placeholder}
          onChange={(e) => setDraft(e.target.value)} onBlur={() => draft.trim() !== value && void save(def.key as SettingKey, draft)} className={cn(input, "h-auto py-2")} />
        <span className="text-right text-[11px] text-muted-foreground">{draft.length}/{def.max}</span>
      </span>
    </Shell>
  );
}

/** Emails sent today against the daily limit, what they were, and the last two weeks. */
function UsageMeter({ usage }: { usage: Usage }) {
  const { today, limit, history } = usage;
  const pct = Math.min(100, Math.round((today.sent / limit) * 100));
  const tone = today.sent >= limit ? "bg-bad" : pct >= 80 ? "bg-warn" : "bg-primary";
  const kinds = Object.entries(today.byKind).sort((a, b) => b[1] - a[1]);
  const label = (k: string) => SETTING_DEFS.find((d) => d.key === `email.${k}`)?.label ?? k;
  const peak = Math.max(1, limit, ...history.map((h) => h.sent));
  return (
    <div className="space-y-3 border-b border-line px-4 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm"><b className="text-2xl font-semibold tabular-nums">{today.sent}</b> <span className="text-muted-foreground">of {limit} sent today</span></span>
        <span className="text-xs text-muted-foreground tabular-nums">{Math.max(0, limit - today.sent)} left{today.failed ? ` · ${today.failed} failed` : ""}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={today.sent} aria-label="Emails sent today">
        <div className={cn("h-full rounded-full transition-all", tone)} style={{ width: `${pct}%` }} />
      </div>
      {today.sent >= limit && <p className="text-xs text-bad">The daily limit is reached. Emails wait until tomorrow; nothing is lost.</p>}
      {kinds.length > 0 && <p className="text-xs text-muted-foreground">{kinds.map(([k, n]) => `${label(k)} ${n}`).join(" · ")}</p>}
      {history.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Last {history.length} day{history.length === 1 ? "" : "s"}</summary>
          <ul className="mt-2 space-y-1">
            {history.map((h) => (
              <li key={h.day} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3">
                <span className="tabular-nums text-muted-foreground">{h.day}{h.day === usage.day ? " (today)" : ""}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-primary/70" style={{ width: `${Math.round((h.sent / peak) * 100)}%` }} /></span>
                <span className="tabular-nums">{h.sent}{h.failed ? <span className="text-bad"> · {h.failed} failed</span> : null}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-muted-foreground">Counts only what this app sent. Days change at midnight Paris time. Brevo&apos;s own dashboard is the final word on your allowance.</p>
        </details>
      )}
    </div>
  );
}

function Card({ icon: Icon, title, text, right, children }: { icon: React.ElementType; title: string; text: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{title}</h2>
            <p className="text-xs text-muted-foreground">{text}</p>
          </div>
        </div>
        {right}
      </header>
      {children}
    </section>
  );
}

/** Admin settings: site controls, which emails go out, which features visitors can use, and the limits. Saved the moment a change is made. */
export function SettingsSection() {
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<SettingKey | null>(null);
  const [testing, setTesting] = useState(false);
  const [askMaintenance, setAskMaintenance] = useState(false);

  const load = useCallback(() => {
    fetch("/api/admin/settings").then((r) => (r.ok ? r.json() : Promise.reject())).then((d: Loaded) => setData(d)).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const save: Save = async (key, value) => {
    if (!data) return false;
    const before = data;
    setData({ ...data, settings: { ...data.settings, [key]: value } }); // shows at once, put back if saving fails
    setBusy(key);
    try {
      const r = await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes: { [key]: value } }) });
      const j = (await r.json().catch(() => ({}))) as Partial<Loaded> & { error?: string };
      if (!r.ok || !j.settings) { setData(before); toast(j.error || "Couldn't save that"); return false; }
      setData({ settings: j.settings, email: j.email ?? before.email, usage: j.usage ?? before.usage });
      const d = defOf(key);
      toast(`${d?.label}: ${typeof value === "boolean" ? (value ? "on" : "off") : d?.kind === "text" ? "saved" : value}`);
      return true;
    } catch {
      setData(before);
      toast("Couldn't save that");
      return false;
    } finally { setBusy(null); }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      const r = await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ test: true }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; to?: string };
      toast(r.ok ? `Test email sent to ${j.to}` : j.error || "Couldn't send the test email");
      load(); // the count changes
    } finally { setTesting(false); }
  };

  if (failed) return <div className="rounded-xl border border-line bg-surface p-6 text-sm text-muted-foreground">Couldn&apos;t load the settings. Refresh the page to try again.</div>;
  if (!data) return <div className="space-y-2 rounded-xl border border-line bg-surface p-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>;

  const { settings, email } = data;
  const group = (g: SettingDef["group"]) => SETTING_DEFS.filter((d) => d.group === g) as readonly SettingDef[];
  const emailDefs = group("email");
  const master = emailDefs[0];
  const maintenance = settings["maintenance.on"];

  /** One row, whatever its kind. */
  const row = (d: SettingDef, disabled?: boolean) => {
    const v = settings[d.key as SettingKey];
    if (d.kind === "bool") return <BoolRow key={d.key} def={d} on={v as boolean} disabled={disabled} busy={busy === d.key}
      onChange={(next) => (d.key === "maintenance.on" && next ? setAskMaintenance(true) : void save(d.key as SettingKey, next))} />;
    if (d.kind === "number") return <NumberRow key={d.key} def={d} value={v as number} busy={busy === d.key} save={save} />;
    return <TextRow key={d.key} def={d} value={v as string} busy={busy === d.key} save={save} />;
  };

  return (
    <div className="space-y-5">
      {maintenance && (
        <div role="status" className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
          <b>Maintenance mode is on.</b> Visitors see a &quot;back soon&quot; page. This admin area, sign-in and the daily job still work.
        </div>
      )}

      <Card icon={Globe} title="Site" text="Take the site offline for a while, or stop new people from joining."
        right={<Badge tone={maintenance ? "warn" : "good"}>{maintenance ? "In maintenance" : "Live"}</Badge>}>
        <ul className="divide-y divide-line">{group("site").map((d) => row(d))}</ul>
      </Card>

      <Card icon={Mail} title="Emails"
        text={!email.configured ? "Email service is not set up, so nothing can be sent." : settings["email.all"] ? <>Emails go out from <b className="text-foreground">{email.sender}</b>. Turn off a kind below to stop only that one.</> : <>All emails are paused. Nothing is sent until you turn on <b className="text-foreground">Send emails</b> below.</>}
        right={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={!email.configured ? "bad" : settings["email.all"] ? "good" : "warn"}>{!email.configured ? "Email not set up" : settings["email.all"] ? "Emails on" : "Emails paused"}</Badge>
            <Button type="button" variant="outline" size="sm" onClick={sendTest} disabled={testing || !email.configured}>
              {testing ? <Loader2 className="animate-spin" /> : <Send />} Send test email
            </Button>
          </span>
        }>
        {!email.configured && (
          <p className="border-b border-line bg-warn/10 px-4 py-2.5 text-xs text-warn">
            Add <code>BREVO_API_KEY</code> and <code>BREVO_SENDER_EMAIL</code> to the server&apos;s environment settings. The switches below are saved either way and apply once email is set up.
          </p>
        )}
        <UsageMeter usage={data.usage} />
        <ul className="divide-y divide-line">{emailDefs.map((d) => row(d, d !== master && !settings["email.all"]))}</ul>
        {!settings["email.all"] && <p className="border-t border-line px-4 py-2.5 text-xs text-muted-foreground">All emails are paused, so the switches above have no effect until you turn on <b>{master.label}</b>.</p>}
      </Card>

      <Card icon={ToggleRight} title="Features" text="Turn off anything visitors can create, for example if it is being misused. What already exists is never deleted.">
        <ul className="divide-y divide-line">{group("features").map((d) => row(d))}</ul>
      </Card>

      <Card icon={Gauge} title="Limits" text="How much one person or address can do. Lowering a limit never removes what already exists. A change is saved when you leave the box or press Enter.">
        <ul className="divide-y divide-line">{group("limits").map((d) => row(d))}</ul>
      </Card>

      <ConfirmDialog open={askMaintenance} busy={busy === "maintenance.on"} danger={false} confirmLabel="Turn on" title="Turn on maintenance mode?"
        text="Visitors will see a “back soon” page instead of the site, and the APIs answer with a 503. The admin area and sign-in stay open, so you can turn it off here. Nothing is deleted."
        onConfirm={async () => { await save("maintenance.on", true); setAskMaintenance(false); }} onCancel={() => setAskMaintenance(false)} />
    </div>
  );
}
