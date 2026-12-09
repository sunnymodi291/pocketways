"use client";

import { trackStep } from "@/lib/track";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCopied } from "@/lib/use-copied";
import { manageToast } from "@/lib/manage-toast";
import { useAccount } from "@/lib/use-account";
import { BellRing, Check, CalendarDays, CalendarPlus, ChevronDown, ExternalLink, Link2, Loader2, Printer, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { DayPlan } from "@/lib/engine";
import { buildIcs, download, googleCalUrl, slotLines } from "@/lib/export";
import { connectGoogleCalendar } from "@/lib/google-calendar";
import { waUrl } from "@/lib/links";
import { GoogleCalendarIcon, WhatsAppIcon } from "./brand-icons";
import { SignInButton } from "./sign-in";
import { printItinerary, type PrintMeta } from "@/lib/print";
import { cn } from "@/lib/utils";

/** First day of `month` (1-12): this year if still ahead, otherwise next year. */
function defaultStart(month: number) {
  const now = new Date();
  let y = now.getFullYear();
  if (new Date(y, month, 0) < now) y += 1;
  const d = new Date(y, month - 1, Math.max(1, month === now.getMonth() + 1 && y === now.getFullYear() ? now.getDate() + 1 : 1));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "5 Dec" style label for the nth day after the start date. */
function fmtDate(start: string, add: number) {
  const [y, m, d] = start.split("-").map(Number);
  if (!y) return "?";
  return new Date(y, m - 1, d + add).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export interface ShareInfo { destId: string; from: string; travelers: number; stay: string }

export function TripExport({ days, destName, month, doc, share }: { days: DayPlan[]; destName: string; month: number; doc?: PrintMeta; share?: ShareInfo }) {
  const router = useRouter();
  const [start, setStart] = useState(() => defaultStart(month));
  const picked = useRef(false); // once the traveller picks a date, the month in the left panel no longer overrides it
  useEffect(() => { if (!picked.current) setStart(defaultStart(month)); }, [month]);
  const [gOpen, setGOpen] = useState(false);
  const startDate = () => { const [y, m, d] = start.split("-").map(Number); return new Date(y, m - 1, d); };
  const { isSignedIn, user } = useAccount();
  const [adding, setAdding] = useState(false);
  const oneClick = async () => {
    if (!isSignedIn || !user) return toast("Sign in with Google to add the trip to your calendar in one click");
    setAdding(true);
    try {
      const r = await fetch("/api/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: destName,
          start,
          days: days.map((d) => ({ title: `Day ${d.day}: ${d.title}`, description: [...slotLines(d), d.tip ? `Tip: ${d.tip}` : ""].filter(Boolean).join("\n") })),
        }),
      });
      if (r.ok) return toast(`Added ${days.length} days to your "Pocketways trips" calendar`);
      const e = (await r.json().catch(() => ({}))) as { error?: string };
      if (e.error === "needs_google" || e.error === "needs_calendar_scope") {
        toast("Google needs your permission to add events. Redirecting…");
        await connectGoogleCalendar();
        return;
      }
      toast(`Couldn't add to Google Calendar (${e.error ?? r.status}). Use the links below instead`);
    } catch (err) {
      console.error("calendar", err);
      const msg = (err as { errors?: { longMessage?: string; message?: string }[] })?.errors?.[0];
      toast(msg?.longMessage || msg?.message || "Couldn't reach Google Calendar. Use the links below instead");
    } finally {
      setAdding(false);
    }
  };
  const [sharing, setSharing] = useState<"link" | "wa" | null>(null);
  const [copied, flashCopied] = useCopied();
  /** Creates the public link for this plan (with the traveller's edits) and returns its full address. */
  const createLink = async () => {
    if (!share) return null;
    const r = await fetch("/api/trips/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destId: share.destId, from: share.from, days: days.length, travelers: share.travelers, stay: share.stay, month, plan: days }),
    });
    const j = (await r.json().catch(() => ({}))) as { path?: string; error?: string };
    if (!r.ok || !j.path) throw new Error(j.error || "Couldn't create the link");
    trackStep("share");
    return location.origin + j.path;
  };
  const shareLink = async () => {
    setSharing("link");
    try {
      const url = await createLink();
      if (!url) return;
      try { await navigator.clipboard.writeText(url); flashCopied(); }
      catch { window.prompt("Copy this link", url); }
    } catch (e) { toast((e as Error).message || "Couldn't create the link. Try again"); }
    finally { setSharing(null); }
  };
  const shareWhatsApp = async () => {
    setSharing("wa");
    try {
      const url = await createLink();
      if (url) {
        window.open(waUrl(`My ${destName} plan, ${days.length} days, day by day: ${url}`), "_blank", "noopener");
        manageToast("Share link created.", "shares", router.push);
      }
    } catch (e) { toast((e as Error).message || "Couldn't create the link. Try again"); }
    finally { setSharing(null); }
  };
  const [reminding, setReminding] = useState(false);
  const remind = async () => {
    if (!share) return;
    setReminding(true);
    try {
      const r = await fetch("/api/me/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "trip", destId: share.destId, from: share.from, startDate: start, days: days.length }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error || "Couldn't set the reminder");
      trackStep("remind");
      manageToast(`Reminder set. We'll email you the day before ${fmtDate(start, 0)}.`, "reminders", router.push);
    } catch (e) { toast((e as Error).message || "Couldn't set the reminder. Try again"); }
    finally { setReminding(false); }
  };
  const savePdf = () => {
    const meta: PrintMeta = doc ?? { title: `${destName} itinerary`, subtitle: `${days.length} days`, facts: [] };
    if (!printItinerary(days, meta, startDate())) toast("Couldn't open the print dialog. Try again");
  };
  const calendar = () => {
    const [y, m, d] = start.split("-").map(Number);
    if (!y) return toast("Pick a start date first");
    download(`${destName.toLowerCase().replace(/\W+/g, "-")}-itinerary.ics`, buildIcs(days, destName, new Date(y, m - 1, d)));
    toast("Calendar file downloaded. Open it to add the trip");
  };

  const pill = "inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface-2/50 px-3 text-xs font-medium transition-colors hover:border-primary hover:text-primary disabled:opacity-60 [&_svg]:size-3.5 [&_svg]:text-primary";
  const primary = "inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60";
  /** An action that needs an account: runs for signed-in people, opens sign-in (with a reason) for everyone else. */
  const gated = (button: React.ReactElement<{ onClick?: () => void }>, title: string, description: string) =>
    isSignedIn ? button : <SignInButton title={title} description={description}>{button}</SignInButton>;

  return (
    <section id="trip-actions" className="mt-4 scroll-mt-16 rounded-xl border border-line bg-surface px-3 pt-3 pb-1 print:hidden" aria-label="Calendar, share and save">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-3">
        <h3 className="text-sm font-semibold">Take it with you</h3>
        <span className="ml-auto flex items-center gap-2">
          <label htmlFor="trip-start" className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Trip starts</label>
          <input id="trip-start" type="date" value={start} onChange={(e) => { picked.current = true; setStart(e.target.value); }}
            className="h-8 rounded-lg border border-line bg-surface-2 px-2.5 text-xs font-medium text-foreground outline-none transition-colors [color-scheme:light] focus:border-primary dark:[color-scheme:dark]" />
        </span>
        <p className="w-full text-[11px] text-muted-foreground">{fmtDate(start, 0)} to {fmtDate(start, days.length - 1)} · {days.length} day{days.length > 1 ? "s" : ""}. Calendar, reminders and the PDF use these dates.</p>
      </div>

      <Row icon={<CalendarDays />} title="Add to calendar" hint={`All ${days.length} days as events`}>
        {gated(
          <button type="button" disabled={adding} onClick={oneClick} title={`Adds all ${days.length} days to a "Pocketways trips" calendar in your Google Calendar`} className={primary}>
            {adding ? <Loader2 className="size-3.5 animate-spin" /> : <GoogleCalendarIcon className="size-4" />} {adding ? "Adding…" : "Google Calendar"}
          </button>,
          "Add this trip to your calendar", "Sign in with Google and every day of the plan lands in your calendar in one click.",
        )}
        <button type="button" onClick={calendar} title="Download a file for Apple Calendar or Outlook" className={pill}><CalendarPlus /> Apple / Outlook</button>
        <button type="button" onClick={() => setGOpen((o) => !o)} aria-expanded={gOpen} title="Add one day at a time, no sign-in needed" className={pill}>
          One day at a time <ChevronDown className={cn("!text-muted-foreground transition-transform duration-200", gOpen && "rotate-180")} />
        </button>
      </Row>
      {gOpen && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-surface-2/50 p-2.5">
          <span className="text-[11px] text-muted-foreground">Opens Google Calendar, press Save:</span>
          {days.map((d) => (
            <a key={d.day} href={googleCalUrl(d, destName, startDate())} target="_blank" rel="noopener" className={pill}>Day {d.day} <ExternalLink /></a>
          ))}
        </div>
      )}

      {share && (
        <>
          <Row icon={<Share2 />} title="Share this plan" hint={<>{copied ? <b className="text-good">Link copied.</b> : "Anyone with the link can view it."} <ManageLink href="/account#shares" /></>}>
            {gated(
              <button type="button" disabled={!!sharing} onClick={shareLink} className={pill}>{sharing === "link" ? <Loader2 className="animate-spin" /> : copied ? <Check /> : <Link2 />} {copied ? "Copied" : "Copy link"}</button>,
              "Share this trip", "Sign in with Google to create a link anyone can open, with your edits included.",
            )}
            {gated(
              <button type="button" disabled={!!sharing} onClick={shareWhatsApp} className={pill}>{sharing === "wa" ? <Loader2 className="animate-spin" /> : <WhatsAppIcon className="!text-whatsapp" />} WhatsApp</button>,
              "Share this trip", "Sign in with Google to create a link anyone can open, with your edits included.",
            )}
          </Row>
          <Row icon={<BellRing />} title="Remind me" hint={<>Email the day before. <ManageLink href="/account#reminders" /></>}>
            {gated(
              <button type="button" disabled={reminding} onClick={remind} className={pill}>{reminding ? <Loader2 className="animate-spin" /> : <BellRing />} Set reminder</button>,
              "Get a trip reminder", "Sign in with Google and we'll email you the day before your trip, plus a weather heads-up.",
            )}
          </Row>
        </>
      )}

      <Row icon={<Printer />} title="Save a copy" hint="A clean page to print or keep as PDF">
        <button type="button" onClick={savePdf} className={pill}><Printer /> Download PDF</button>
      </Row>
    </section>
  );
}

/** One kind of action: what it does on the left, the ways to do it on the right. */
/** A small link to where the thing just made can be managed. */
function ManageLink({ href }: { href: string }) {
  return <Link href={href} className="font-medium text-primary underline-offset-2 hover:underline">Manage in Account</Link>;
}

function Row({ icon, title, hint, children }: { icon: React.ReactNode; title: string; hint: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-2.5">
      <div className="flex min-w-[170px] flex-1 items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-primary [&_svg]:size-4">{icon}</span>
        <span className="min-w-0">
          <b className="block text-[13px] font-semibold">{title}</b>
          <span className="block text-[11px] leading-snug text-muted-foreground">{hint}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}