"use client";

import { ArrowUp, Check, Copy, ExternalLink, MapPin, Mountain, MessageCircle, Plane, RotateCcw, Search, TreePalm, Trash2, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { describe } from "@/lib/assist";
import { ORIGINS, VIBES } from "@/lib/catalog-store";
import { BOT_NAME } from "@/lib/chat";
import { ChatSync } from "./chat-sync";
import { restoreChat, useChat, type Bubble } from "@/lib/chat-store";
import { destOf } from "@/lib/engine";
import { logClick } from "@/lib/track";
import { useTrip } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const STARTERS = ["Where can I go for 3 days under ₹10k?", "Is Goa good in July?", "Plan 4 days in Manali", "Best places for a couple in December"];
/** A small label that appears on hover or keyboard focus. Sits above the chat window, which is itself above the page. */
function Tip({ label, children }: { label: string; children: React.ReactElement }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side="top" sideOffset={6} className="z-[100]">{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
const FOLLOW = ["Make it cheaper", "Best month to go?", "Plan it day by day"];
const dayKey = (t: number) => new Date(t).toDateString();
/** The day label above a run of messages, like a WhatsApp chat: Today, Yesterday, or the date. */
function dayLabel(t: number): string {
  const d = new Date(t), now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}
const time = (t: number) => new Date(t).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/**
 * Brings an answer in letter by letter, each letter fading in softly. The whole answer is laid out from the start,
 * so lines never re-wrap or jump while it appears and the bubble keeps its size. Timed by the clock, so it stays
 * even on any screen. Shows it whole at once for people who prefer less motion.
 */
function Typed({ id, text, onTick }: { id: number; text: string; onTick: () => void }) {
  const settle = useChat((s) => s.settle);
  const [shown, setShown] = useState(() => (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? text.length : 0));
  const done = shown >= text.length;
  useEffect(() => {
    if (done) { settle(id); return; }
    const perSec = Math.min(190, Math.max(80, text.length / 1.6)); // long answers speed up a little, so none drags on
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const n = Math.min(text.length, Math.floor(((now - t0) / 1000) * perSec));
      setShown((v) => (n > v ? n : v));
      if (n < text.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, id, settle, done]);
  useEffect(() => { onTick(); }, [shown, onTick]);
  return (
    <span aria-label={text}>
      {Array.from(text).map((ch, i) => <span key={i} aria-hidden className="transition-opacity duration-300 ease-out" style={{ opacity: i < shown ? 1 : 0 }}>{ch}</span>)}
    </span>
  );
}

export type Mood = "online" | "typing" | "offline" | "trouble";
const EYE = { fill: "var(--orb-eye, var(--primary-2))" };
const INK = { stroke: "var(--orb-eye, var(--primary-2))" };

/** Waymate's mark: a friendly little robot head. Its face follows how the assistant is doing: smiling when ready, dots while writing, closed eyes when offline, a worried mouth when something went wrong. */
export function Orb({ className, mood = "online" }: { className?: string; mood?: Mood }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <g opacity={mood === "offline" ? 0.55 : 1}>
        <path d="M12 5.6V3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="12" cy="2.5" r="1.4" fill="currentColor" className={mood === "typing" ? "animate-pulse" : undefined} />
        <rect x="1.4" y="10.6" width="2.2" height="4.6" rx="1.1" fill="currentColor" />
        <rect x="20.4" y="10.6" width="2.2" height="4.6" rx="1.1" fill="currentColor" />
        <rect x="4.2" y="5.6" width="15.6" height="14" rx="5" fill="currentColor" />
        {mood === "offline" ? (<>
          <path d="M7.6 12.2h2.8M13.6 12.2h2.8" style={INK} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M10.4 16.6h3.2" style={INK} strokeWidth="1.5" strokeLinecap="round" />
        </>) : (<>
          <rect x="7.6" y="9.6" width="2.8" height={mood === "trouble" ? 3 : 3.8} rx="1.4" style={EYE} />
          <rect x="13.6" y="9.6" width="2.8" height={mood === "trouble" ? 3 : 3.8} rx="1.4" style={EYE} />
          {mood === "typing" ? (
            <g style={EYE}>{[9.4, 12, 14.6].map((x, i) => <circle key={x} cx={x} cy="16.4" r="1" className="animate-bounce" style={{ animationDelay: `${i * 0.15}s`, transformBox: "fill-box", transformOrigin: "center" }} />)}</g>
          ) : mood === "trouble" ? (
            <path d="M9.4 17.3c.8-.7 1.6-1 2.6-1s1.8.3 2.6 1" style={INK} strokeWidth="1.5" strokeLinecap="round" />
          ) : (
            <path d="M9.4 16.4c.8.6 1.6.9 2.6.9s1.8-.3 2.6-.9" style={INK} strokeWidth="1.5" strokeLinecap="round" />
          )}
        </>)}
      </g>
    </svg>
  );
}

/** The round face of the assistant. */
function Avatar({ className, mood }: { className?: string; mood?: Mood }) {
  return <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-primary-2 text-primary-foreground shadow-sm", className)}><Orb mood={mood} className="size-5" /></span>;
}

/** Three bouncing dots while an answer is on its way. */
function Dots() {
  return (
    <span className="flex items-center gap-1 py-1" role="status" aria-label={`${BOT_NAME} is typing`}>
      {[0, 1, 2].map((i) => <i key={i} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${i * 0.15}s` }} />)}
    </span>
  );
}

/** What the assistant is doing right now, for the little status dot and line. Depends on the connection, whether an answer is being written, and whether the last try failed. */
export function useChatStatus() {
  const busy = useChat((s) => s.busy);
  const last = useChat((s) => s.messages[s.messages.length - 1]);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  if (!online) return { dot: "bg-muted-foreground", text: "Offline · check your connection", mood: "offline" as Mood };
  if (busy || last?.typing) return { dot: "bg-good animate-pulse", text: "typing…", mood: "typing" as Mood };
  if (last?.error) return { dot: "bg-warn", text: "Having trouble · try again in a bit", mood: "trouble" as Mood };
  return { dot: "bg-good", text: "Online · your trip buddy", mood: "online" as Mood };
}

/** The trip assistant: a floating chat window that answers from Pocketways' own data and can turn an answer into a search. */
export function ChatSheet() {
  const { open, setOpen, messages, busy, push, setBusy, clear } = useChat();
  const router = useRouter();
  const path = usePathname();
  const [q, setQ] = useState("");
  const status = useChatStatus();
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // follow the newest text only while they are at the bottom; scrolling up to read must not be pulled back down
  const toEnd = useCallback((force = false) => {
    const el = scroller.current;
    if (!el || (!force && !stick.current)) return;
    el.scrollTop = el.scrollHeight;
  }, []);
  // whenever the conversation grows (typing, buttons appearing under an answer), stay pinned to the bottom if that is where they are
  useEffect(() => {
    const el = content.current;
    if (!open || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => toEnd());
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, toEnd]);
  const lastRole = messages[messages.length - 1]?.role;
  useEffect(() => { if (open) { stick.current = true; toEnd(true); } }, [open, toEnd]);
  useEffect(() => { if (lastRole === "user") { stick.current = true; toEnd(true); } else toEnd(); }, [messages, busy, lastRole, toEnd]); // a block body: an effect must not return anything but a cleanup function
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, setOpen]);

  const ask = async (text: string, again = false) => {
    const t = text.trim();
    if (t.length < 2 || busy) return;
    setQ("");
    const kept = useChat.getState().messages.filter((m) => !m.error);
    // "again" asks the same question once more: the question is already in the chat, so it is not added a second time
    const history = (again ? kept : [...kept, { role: "user" as const, text: t }]).slice(-8).map((m) => ({ role: m.role, text: m.text }));
    if (!again) push({ role: "user", text: t });
    setBusy(true);
    try {
      const S = useTrip.getState().S;
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history, trip: { from: S.from, days: S.days, month: S.month, budget: S.budgetMode === "pp" ? S.budget : undefined, travelers: S.travelers } }) });
      const j = (await r.json().catch(() => ({}))) as { reply?: string; places?: string[]; filters?: Record<string, unknown>; links?: Bubble["links"]; error?: string; left?: number };
      if (typeof j.left === "number") setLeft((c) => ({ left: j.left as number, max: c?.max ?? 15 }));
      if (r.status === 429) setLeft((c) => ({ left: 0, max: c?.max ?? 15 }));
      if (!r.ok || !j.reply) push({ role: "assistant", text: j.error || "Couldn't get an answer. Please try again.", error: true });
      else push({ role: "assistant", text: j.reply, places: j.places, filters: j.filters, links: (j.links ?? []).filter((l) => /^https:\/\//.test(l.href)), typing: true });
    } catch { push({ role: "assistant", text: "Couldn't reach the assistant. Check your connection and try again.", error: true }); }
    finally {
      setBusy(false); input.current?.focus();
      fetch("/api/chat", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j: { left?: number; max?: number } | null) => { if (j && typeof j.left === "number") setLeft({ left: j.left, max: j.max ?? 15 }); }).catch(() => {});
    }
  };

  /** Drops the last answer (or the error) and asks the question before it again. */
  const retry = () => {
    if (busy) return;
    const list = useChat.getState().messages;
    const last = list[list.length - 1];
    if (!last || last.role !== "assistant") return;
    const q0 = [...list].reverse().find((m) => m.role === "user");
    if (!q0) return;
    useChat.getState().drop(last.id);
    void ask(q0.text, true);
  };
  const [left, setLeft] = useState<{ left: number; max: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    fetch("/api/chat", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j: { left?: number; max?: number } | null) => { if (j && typeof j.left === "number") setLeft({ left: j.left, max: j.max ?? 15 }); }).catch(() => {});
  }, [open]);
  const [copied, setCopied] = useState<number | null>(null);
  const copy = (id: number, text: string) => {
    navigator.clipboard?.writeText(text).then(() => { setCopied(id); setTimeout(() => setCopied((c) => (c === id ? null : c)), 1500); }, () => toast("Couldn't copy"));
  };
  const goHome = () => { if (path !== "/") router.push("/"); };
  const openPlace = (id: string) => { const st = useTrip.getState(); st.start(); st.select(id); setOpen(false); goHome(); };
  const search = (f: NonNullable<Bubble["filters"]>) => {
    const st = useTrip.getState();
    st.set(f); st.start(); setOpen(false); goHome();
    toast(`Searching: ${describe(f, { origins: ORIGINS, vibes: VIBES }).join(" · ")}`);
  };

  if (!open) return null;
  return (
    <div role="dialog" aria-label={`Chat with ${BOT_NAME}`} className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-surface animate-in fade-in-0 slide-in-from-bottom-4 duration-200 sm:inset-auto sm:right-4 sm:bottom-4 sm:h-[min(680px,calc(100dvh-32px))] sm:w-[400px] sm:rounded-2xl sm:border sm:border-line sm:shadow-2xl min-[1101px]:[body:has([data-view=results])_&]:top-[76px]! min-[1101px]:[body:has([data-view=results])_&]:right-3! min-[1101px]:[body:has([data-view=results])_&]:bottom-3! min-[1101px]:[body:has([data-view=results])_&]:h-auto! min-[1101px]:[body:has([data-view=results])_&]:w-[420px]! min-[1400px]:[body:has([data-view=results])_&]:right-[444px]! min-[1400px]:[body:has([data-view=results])_&]:w-[400px]! print:hidden">
      <header className="flex items-center gap-3 border-b border-line bg-surface-2/60 px-4 py-3">
        <span className="relative"><Avatar mood={status.mood} className="size-10" /><i className={`absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-surface transition-colors ${status.dot}`} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <b className="block text-[15px] leading-tight font-semibold">{BOT_NAME}</b>
          <span className="block truncate text-xs text-muted-foreground" aria-live="polite">{status.text}</span>
        </div>
        {messages.length > 0 && <Tip label="Clear chat"><button type="button" onClick={clear} aria-label="Clear chat" className="grid size-9 place-items-center rounded-full border border-line text-muted-foreground transition-colors hover:border-primary hover:text-primary"><Trash2 className="size-4" /></button></Tip>}
        <Tip label="Close"><button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="grid size-9 place-items-center rounded-full text-muted-foreground transition-[background-color,color,transform] duration-200 hover:bg-surface-2 hover:text-foreground active:scale-90"><X className="size-5" /></button></Tip>
      </header>

      <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
        <div ref={content} className="space-y-4">
        <div className="flex items-start gap-2">
          <Avatar />
          <div className="max-w-[82%] rounded-2xl rounded-tl-md bg-surface-2 px-3.5 py-2.5 text-sm leading-relaxed">
            Hi, I&apos;m {BOT_NAME}! I can help you pick a place, the best month and roughly what it costs. Where are you thinking of going?
          </div>
        </div>
        {!messages.length && (
          <div className="flex flex-wrap justify-end gap-2 pl-10">
            {STARTERS.map((s) => <button key={s} type="button" onClick={() => void ask(s)} className="rounded-full border border-primary/40 px-3 py-1.5 text-left text-[13px] text-primary transition-colors hover:bg-primary hover:text-primary-foreground">{s}</button>)}
          </div>
        )}
        {messages.map((m, i) => (
          <Fragment key={m.id}>
            {(i === 0 || dayKey(m.at) !== dayKey(messages[i - 1].at)) && <div className="flex justify-center"><span className="rounded-full bg-surface-2 px-3 py-1 text-[11px] font-medium text-muted-foreground">{dayLabel(m.at)}</span></div>}
            {m.role === "user" ? (
          <div className="flex flex-col items-end gap-1">
            <div className="max-w-[82%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-sm leading-relaxed text-primary-foreground"><p className="whitespace-pre-wrap">{m.text}</p></div>
            <span className="px-1 text-[10px] text-muted-foreground">{time(m.at)}</span>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <Avatar />
            <div className="min-w-0 max-w-[82%]">
              <div className={cn("rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm leading-relaxed", m.error ? "border border-bad/40 bg-bad/10 text-bad" : "bg-surface-2")}>
                <p className="whitespace-pre-wrap">{m.typing ? <Typed id={m.id} text={m.text} onTick={() => toEnd()} /> : m.text}</p>
                {!m.typing && !!m.places?.length && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
                    {m.places.map((id) => <button key={id} type="button" onClick={() => openPlace(id)} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary hover:text-primary"><MapPin className="size-3 text-primary" />{destOf(id)?.name ?? id}</button>)}
                  </div>
                )}
                {!m.typing && m.filters && Object.keys(m.filters).length > 0 && (
                  <button type="button" onClick={() => search(m.filters!)} className="mt-2 flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"><Search className="size-3.5" /> Show these trips</button>
                )}
              </div>
              {!m.typing && !!m.links?.length && (
                <div className="mt-2">
                  <div className="flex flex-wrap gap-1.5">
                    {m.links.map((l) => l.sponsored ? (
                      <a key={l.href} href={l.href} target="_blank" rel="noopener sponsored" onClick={() => logClick({ kind: "flight", dest: l.dest ?? "", from: l.from ?? "", month: l.month, price: l.price })} className="flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"><Plane className="size-3.5" />{l.label}<ExternalLink className="size-3 opacity-70" /></a>
                    ) : (
                      <a key={l.href} href={l.href} target="_blank" rel="noopener" className="flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary hover:text-primary">{l.label}<ExternalLink className="size-3 opacity-60" /></a>
                    ))}
                  </div>
                  <p className="mt-1.5 px-1 text-[10px] text-muted-foreground">{m.links.some((l) => l.sponsored) ? "The orange fare link is an affiliate link: we may earn a commission at no extra cost to you. " : ""}Prices change, so check them on the site. <a href="/disclosure" className="underline">Affiliate disclosure</a></p>
                </div>
              )}
              {!m.typing && (
                <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 px-1 text-[10px] text-muted-foreground">
                  <span className="mr-1 text-[11px]">{BOT_NAME} · {time(m.at)}</span>
                  {m.error ? (
                    i === messages.length - 1 && <button type="button" disabled={busy} onClick={retry} className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"><RotateCcw className="size-3" /> Try again</button>
                  ) : (
                    <>
                      <Tip label={copied === m.id ? "Copied" : "Copy answer"}><button type="button" onClick={() => copy(m.id, m.text)} aria-label="Copy this answer" className="grid size-7 place-items-center rounded-full transition-colors hover:bg-surface-2 hover:text-foreground">{copied === m.id ? <Check className="size-3.5 text-good" /> : <Copy className="size-3.5" />}</button></Tip>
                      {i === messages.length - 1 && <Tip label="Ask again"><button type="button" disabled={busy} onClick={retry} aria-label="Ask again for a different answer" className="grid size-7 place-items-center rounded-full transition-colors hover:bg-surface-2 hover:text-foreground disabled:opacity-40"><RotateCcw className="size-3.5" /></button></Tip>}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
            )}
            {m.role === "assistant" && !m.typing && !m.error && !busy && i === messages.length - 1 && (
              <div className="-mt-1 flex flex-wrap gap-1.5 pl-10" aria-label="Quick follow-ups">
                {FOLLOW.map((x) => <button key={x} type="button" onClick={() => void ask(x)} className="rounded-full border border-line bg-surface-2/50 px-3 py-1.5 text-xs font-medium text-foreground/80 transition-colors hover:border-primary/60 hover:text-primary">{x}</button>)}
              </div>
            )}
          </Fragment>
        ))}
        {busy && (
          <div className="flex items-start gap-2"><Avatar /><div className="rounded-2xl rounded-tl-md bg-surface-2 px-3.5 py-2.5"><Dots /></div></div>
        )}
        <div ref={end} />
        </div>
      </div>

      <div className="border-t border-line bg-surface px-3 pt-3 pb-2">
        <form onSubmit={(e) => { e.preventDefault(); void ask(q); }} className="flex items-center gap-2 rounded-full border border-line bg-surface-2/60 py-1 pr-1 pl-4 transition-colors focus-within:border-primary">
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} maxLength={400} placeholder={`Message ${BOT_NAME}…`} aria-label={`Message ${BOT_NAME}`} className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
          <button type="submit" disabled={busy || q.trim().length < 2} aria-label="Send" className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-40"><ArrowUp className="size-4" /></button>
        </form>
        <p className="mt-2 flex items-center justify-center gap-x-2 text-[11px] text-muted-foreground" aria-live="polite">
          {left && <span className={cn("shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 font-medium tabular-nums", left.left === 0 ? "bg-bad/15 text-bad" : left.left <= 3 ? "bg-primary/15 text-primary" : "bg-surface-2")}>{left.left === 0 ? "None left this hour" : `${left.left}/${left.max} left this hour`}</span>}
          <span className="truncate">AI can make mistakes. Check prices.</span>
        </p>
      </div>
    </div>
  );
}

/** The round button floating in the corner that opens the chat. Hidden while the chat is open. */
function Launcher() {
  const { open, setOpen } = useChat();
  const status = useChatStatus();
  // Once someone has talked to the assistant they know it is there, so the greeting bubble stops for good on this device.
  const [used, setUsed] = useState(true);
  const sent = useChat((x) => x.messages.some((m) => m.role === "user"));
  useEffect(() => {
    try {
      if (sent) localStorage.setItem("pw.chat.used", "1");
      setUsed(sent || localStorage.getItem("pw.chat.used") === "1");
    } catch { setUsed(sent); }
  }, [sent]);
  if (open) return null;
  return (
    <button type="button" onClick={() => setOpen(true)}
      aria-label={`Chat with ${BOT_NAME}, the trip assistant`}
      className={cn("pw-launcher group/chat fixed top-[84px] right-6 z-50 grid size-12 place-items-center rounded-full text-primary-foreground [--A:31px] [--B:10px] transition-transform duration-300 ease-[var(--ease)] active:scale-95 sm:[--A:36px] sm:[--B:11px] max-[1100px]:[body:has([data-bottombar])_&]:hidden sm:top-auto sm:right-7 sm:bottom-5 sm:size-14 min-[1101px]:[body:has([data-view=results])_&]:right-[444px] print:hidden")}>
      {/* a Saturn-style ring: the button is the planet, the ring is tilted, and trip icons travel along it, passing behind the button and in front of it */}
      <span aria-hidden className="pw-disc pointer-events-none absolute inset-0 rounded-full border border-white/20 bg-gradient-to-br from-primary to-primary-2 shadow-[0_0_0_4px_rgb(255_255_255/0.05),0_8px_28px_-4px_rgb(217_81_29/0.55)] transition-shadow duration-300 group-hover/chat:shadow-[0_0_0_6px_rgb(255_255_255/0.07),0_10px_34px_-4px_rgb(217_81_29/0.75)]" />
      <span aria-hidden className="pw-saturn-ring pw-saturn-back" />
      <span aria-hidden className="pw-saturn-ring pw-saturn-front" />
      {[[Plane, 0], [TreePalm, 90], [MapPin, 180], [Mountain, 270]].map(([Icon, deg]) => {
        const I = Icon as typeof Plane;
        return (
          <span key={deg as number} aria-hidden className={`pw-saturn-item pointer-events-none absolute grid size-[18px] place-items-center rounded-full bg-[#fff8f1] text-primary shadow-[0_3px_8px_rgb(0_0_0/0.4),0_1px_2px_rgb(0_0_0/0.25)]`} style={{ "--t": `${deg}deg`, animationDelay: `${-(deg as number) / 15}s` } as React.CSSProperties}>
            <I className="size-3" strokeWidth={2.8} />
          </span>
        );
      })}
      {!used && <span aria-hidden className="pw-launcher-bubble pointer-events-none absolute top-1/2 right-full mr-[20px] -translate-y-1/2 rounded-2xl rounded-br-[3px] bg-primary-2 bg-gradient-to-r from-primary to-primary-2 px-4 py-2.5 text-[13px] font-bold whitespace-nowrap text-primary-foreground shadow-[0_8px_24px_-4px_rgb(217_81_29/0.6)]">
        <span className="inline-flex items-center gap-2">
          Hi! Need a trip idea? <span className="pw-launcher-twinkle inline-block text-[19px] leading-none">👋</span>
        </span>
        <svg aria-hidden viewBox="0 0 8 12" className="absolute right-[-7px] bottom-0 h-3 w-2 text-primary-2" fill="currentColor"><path d="M0 0H1C1 6 3.5 10 8 12H0Z" /></svg>
      </span>}
      <span className="pw-launcher-orb relative z-[1] grid place-items-center"><Orb mood={status.mood} className="size-7 sm:size-8" /></span>
      <i aria-hidden title={status.text} className={cn("absolute top-0.5 right-0.5 size-3 rounded-full border-2 border-primary-2 transition-colors", status.dot)} />
    </button>
  );
}

/** The trip assistant as a whole: the floating button and the chat window. Mounted once for the whole app. */
export function ChatWidget() {
  useEffect(() => restoreChat(), []);
  // The admin area is for running the site, not planning trips, so the assistant's button and window are not shown there.
  const admin = (usePathname() ?? "").startsWith("/admin");
  return <>{!admin && <><Launcher /><ChatSheet /></>}<ChatSync /></>;
}
