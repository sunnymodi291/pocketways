"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useConsent } from "@/lib/consent";
import { cn } from "@/lib/utils";

const KEY = "pw-tour-done";
interface Step { sel: string; title: string; text: string }
const STEPS: Step[] = [
  { sel: 'header form[role="search"]', title: "Just say what you want", text: "Type it the way you'd tell a friend: “4 days in Manali under 10k”." },
  { sel: 'div[role="search"]', title: "Or set it yourself", text: "Pick your city, budget and days, then tap Find trips." },
  { sel: '[aria-label="Map of trips"]', title: "Explore the map", text: "Tap a pin to open that place, its cost and a day-by-day plan." },
  { sel: 'header a[href="/long-weekends"]', title: "Plan around holidays", text: "See the next long weekends and the best way to stretch your leave." },
  { sel: 'button[aria-label^="Chat with Waymate"]', title: "Ask Waymate", text: "Your trip buddy answers questions about places, months and costs." },
];

type Box = { x: number; y: number; w: number; h: number };
const find = (s: Step): Box | null => {
  const el = document.querySelector(s.sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight) return null;
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

/**
 * A standard first-visit tour: the page dims, one thing at a time is lit up with a short note, and Next / Skip move on.
 * It waits until the privacy notice is answered, shows once, and skips any step whose thing is not on screen (small phones).
 */
export function WelcomeTour() {
  const consent = useConsent();
  const [on, setOn] = useState(false);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    if (consent === null) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    try { if (localStorage.getItem(KEY) || document.documentElement.classList.contains("pw-splash")) return; } catch { return; }
    t = setTimeout(() => setOn(true), 1800);
    return () => clearTimeout(t);
  }, [consent]);

  const done = useCallback(() => { setOn(false); try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ } }, []);
  const measure = useCallback(() => setBox(STEPS[i] ? find(STEPS[i]) : null), [i]);

  useLayoutEffect(() => {
    if (!on) return;
    measure();
    window.addEventListener("resize", measure);
    const t = setInterval(measure, 400); // the map and panels settle after the page opens
    return () => { window.removeEventListener("resize", measure); clearInterval(t); };
  }, [on, measure]);

  // a step whose target is not visible is skipped
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => { if (!find(STEPS[i])) { i < STEPS.length - 1 ? setI(i + 1) : done(); } }, 600);
    return () => clearTimeout(t);
  }, [on, i, done]);

  useEffect(() => {
    if (!on) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") done(); if (e.key === "Enter" || e.key === "ArrowRight") { i < STEPS.length - 1 ? setI(i + 1) : done(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [on, i, done]);

  if (!on || !box) return null;
  const s = STEPS[i], last = i === STEPS.length - 1, pad = 6;
  const W = Math.min(320, innerWidth - 24);
  const big = box.w * box.h > 0.5 * innerWidth * innerHeight; // the map fills the screen: no ring, the note sits in the middle
  const below = box.y + box.h + 12 + 170 < innerHeight;
  const left = big ? (innerWidth - W) / 2 : Math.min(Math.max(12, box.x + box.w / 2 - W / 2), innerWidth - W - 12);
  const top = big ? innerHeight * 0.42 : below ? box.y + box.h + pad + 10 : Math.max(12, box.y - pad - 10 - 150);
  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-label="Quick tour">
      <div className="absolute inset-0" onClick={done} />
      <div aria-hidden className="pointer-events-none absolute rounded-xl outline-2 outline-primary transition-all duration-300 ease-out" style={big ? { left: 0, top: 0, width: "100%", height: "100%", outline: "none", background: "rgb(0 0 0 / 0.5)" } : { left: box.x - pad, top: box.y - pad, width: box.w + pad * 2, height: box.h + pad * 2, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.62)" }} />
      <div className={cn("absolute rounded-2xl border border-line bg-surface p-4 shadow-2xl animate-in fade-in-0 zoom-in-95 duration-200")} style={{ left, top, width: W }}>
        <b className="block text-[15px]">{s.title}</b>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{s.text}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className="flex flex-1 gap-1" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
            {STEPS.map((_, n) => <i key={n} className={cn("h-1.5 rounded-full transition-all", n === i ? "w-4 bg-primary" : "w-1.5 bg-surface-2")} />)}
          </span>
          {!last && <button type="button" onClick={done} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">Skip</button>}
          <button type="button" onClick={() => (last ? done() : setI(i + 1))} className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground">{last ? "Got it" : "Next"}</button>
        </div>
      </div>
    </div>
  );
}
