"use client";

import { Bell, BellRing, Download, Loader2, Send, Smartphone, UserCheck, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Badge, ConfirmDialog, EmptyState, Segmented, StatCard } from "./ui";

type Audience = "all" | "users" | "admins" | "me";
type Data = {
  configured: boolean;
  devices: { total: number; signedIn: number; anonymous: number; thisWeek: number; installed: number; admins: number };
  settings: Record<string, boolean>;
  history: { id: number; at: number; by: string; detail: string }[];
};

const SWITCHES: [key: string, label: string, blurb: string][] = [
  ["push.all", "Send notifications", "The master switch. Off stops every notification below, including ones you send by hand."],
  ["push.fareAlert", "Fare alerts", "A flight price dropped below the limit someone set."],
  ["push.fareTip", "Price-drop tips", "A place someone saved is clearly cheaper than usual."],
  ["push.tripReminder", "Trip reminders", "A reminder the day before a trip."],
  ["push.install", "New app installs", "Tells admins when someone adds the app to their home screen, and welcomes that person."],
];
const AUDIENCE: { value: Audience; label: string }[] = [{ value: "all", label: "Everyone" }, { value: "users", label: "Signed in" }, { value: "admins", label: "Admins" }, { value: "me", label: "Just me" }];
const when = (s: number) => new Date(s * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const field = "w-full rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-primary";

/** Admins: who has notifications on, which kinds are sent, and a way to send one by hand. */
export function NotificationsSection() {
  const [d, setD] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [audience, setAudience] = useState<Audience>("me");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);

  const load = useCallback(() => {
    fetch("/api/admin/notifications", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then(setD).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) return <div className="rounded-xl border border-line bg-surface p-6 text-sm text-muted-foreground">Couldn&apos;t load notifications. Refresh to try again.</div>;
  if (!d) return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>;

  const flip = async (key: string, on: boolean) => {
    const before = d;
    setD({ ...d, settings: { ...d.settings, [key]: on } }); // switches at once, put back if saving fails
    const r = await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes: { [key]: on } }) }).catch(() => null);
    if (!r?.ok) { setD(before); toast("Couldn't save that"); } else toast(`${SWITCHES.find((x) => x[0] === key)?.[1]}: ${on ? "on" : "off"}`);
  };

  const count = { all: d.devices.total, users: d.devices.signedIn, admins: d.devices.admins, me: 0 }[audience];
  const valid = title.trim().length > 0 && body.trim().length > 0;
  const send = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, body, url, audience }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; sent?: number; total?: number };
      if (!r.ok) return void toast(j.error || "Couldn't send it");
      toast(j.total ? `Sent to ${j.sent} of ${j.total} devices` : audience === "me" ? "You have no device with notifications on" : "No devices to send to");
      if (audience !== "me") { setTitle(""); setBody(""); setUrl("/"); }
      load();
    } finally { setBusy(false); setAsk(false); }
  };

  return (
    <div className="space-y-5">
      {!d.configured && <div role="status" className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">Notifications are not set up on this server. Add <code>VAPID_PUBLIC_KEY</code> and <code>VAPID_PRIVATE_KEY</code> (make them with <code>node scripts/vapid-keys.mjs</code>), then restart.</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Smartphone} label="Devices" value={d.devices.total} note="with notifications on" />
        <StatCard icon={UserCheck} label="Signed in" value={d.devices.signedIn} note={`${d.devices.anonymous} not signed in`} />
        <StatCard icon={Download} label="Welcomed" value={d.devices.installed} note="after installing the app" />
        <StatCard icon={Users} label="This week" value={d.devices.thisWeek} note={`${d.devices.admins} admin device${d.devices.admins === 1 ? "" : "s"}`} />
      </div>

      <section className="rounded-xl border border-line bg-surface">
        <header className="border-b border-line px-4 py-3"><b className="text-sm">What gets sent</b><span className="ml-2 text-xs text-muted-foreground">automatic notifications, turn off any kind</span></header>
        <ul className="divide-y divide-line">
          {SWITCHES.map(([key, label, blurb], i) => (
            <li key={key} className={cn("flex items-start justify-between gap-4 px-4 py-3.5", i > 0 && !d.settings["push.all"] && "opacity-60")}>
              <div className="min-w-0"><label htmlFor={key} className="text-sm font-medium">{label}</label><p className="mt-0.5 text-xs text-muted-foreground">{blurb}</p></div>
              <Switch id={key} checked={!!d.settings[key]} onCheckedChange={(v) => flip(key, v)} aria-label={label} />
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-line bg-surface">
        <header className="border-b border-line px-4 py-3"><b className="text-sm">Send a notification</b><span className="ml-2 text-xs text-muted-foreground">goes out now and can&apos;t be recalled</span></header>
        <div className="grid gap-4 p-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            <div><span className="mb-1.5 block text-xs font-semibold text-muted-foreground">Send to</span><Segmented value={audience} onChange={setAudience} label="Send to" options={AUDIENCE} /></div>
            <label className="block"><span className="mb-1.5 flex justify-between text-xs font-semibold text-muted-foreground"><span>Title</span><span className="font-normal tabular-nums">{title.length}/60</span></span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Long weekend coming up" className={cn(field, "h-10")} /></label>
            <label className="block"><span className="mb-1.5 flex justify-between text-xs font-semibold text-muted-foreground"><span>Message</span><span className="font-normal tabular-nums">{body.length}/160</span></span><textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={160} rows={3} placeholder="Plan it with friends in a few taps." className={cn(field, "resize-none py-2")} /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-semibold text-muted-foreground">Opens this page</span><input value={url} onChange={(e) => setUrl(e.target.value)} maxLength={200} placeholder="/long-weekends" className={cn(field, "h-10")} /></label>
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">Preview</span>
            <div className="rounded-2xl border border-line bg-surface-2/60 p-3.5">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"><Bell className="size-4" /></span>
                <div className="min-w-0 text-sm"><b className="block truncate">{title || "Title"}</b><span className="block break-words text-xs text-muted-foreground">{body || "Your message appears here."}</span><span className="mt-1 block text-[11px] text-muted-foreground">Pocketways · now</span></div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button type="button" disabled={!valid || busy || !d.configured || !d.settings["push.all"]} onClick={() => (audience === "me" ? void send() : setAsk(true))}>
                {busy ? <Loader2 className="animate-spin" /> : <Send />} {audience === "me" ? "Send test to me" : "Send"}
              </Button>
              {audience !== "me" && <span className="text-xs text-muted-foreground tabular-nums">{count} device{count === 1 ? "" : "s"}</span>}
            </div>
            {!d.settings["push.all"] && <p className="mt-2 text-xs text-warn">Turn on &quot;Send notifications&quot; above first.</p>}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface">
        <header className="border-b border-line px-4 py-3"><b className="text-sm">Sent by hand</b></header>
        {!d.history.length ? <EmptyState icon={BellRing} title="Nothing sent yet" text="Notifications you send from here are listed with who sent them and how many devices got them." /> : (
          <ul className="divide-y divide-line">
            {d.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1 break-words">{h.detail}</span>
                <Badge>{h.by}</Badge>
                <span className="text-xs text-muted-foreground">{when(h.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog open={ask} busy={busy} danger={false} confirmLabel="Send now" title={`Send to ${count} device${count === 1 ? "" : "s"}?`}
        text={`"${title}" goes to ${audience === "all" ? "everyone who turned notifications on" : audience === "users" ? "signed-in people" : "admins"}. It can't be recalled once sent, and you can send to people up to 5 times a day.`}
        onConfirm={send} onCancel={() => setAsk(false)} />
    </div>
  );
}
