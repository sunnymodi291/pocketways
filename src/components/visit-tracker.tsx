"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { deviceId, mayTrack, useConsent } from "@/lib/consent";
import { deviceOf } from "@/lib/source";
import { identifyVisit, trackStep, visitId } from "@/lib/track";

type Out = { k: "v" | "c" | "d"; p: string; v?: string; l?: string; s: number; x?: number; y?: number; sel?: string; rx?: number; ry?: number };
const framed = () => { try { return window.self !== window.top; } catch { return true; } }; // the admin heatmap shows the page in a frame; that must not count as a visit
/** A short path to an element (ids, tags and positions), so the heatmap can find it again in the page. */
const pathTo = (el: Element) => { const parts: string[] = []; let n: Element | null = el; for (let i = 0; n && n !== document.body && i < 7; i++, n = n.parentElement) { if (n.id && /^[A-Za-z][w-]{0,30}$/.test(n.id)) { parts.unshift(`#${n.id}`); break; } const sib = n.parentElement ? [...n.parentElement.children].filter((c) => c.tagName === n!.tagName) : []; parts.unshift(`${n.tagName.toLowerCase()}${sib.length > 1 ? `:nth-of-type(${sib.indexOf(n) + 1})` : ""}`); } return ((n === document.body ? "body > " : "") + parts.join(" > ")).slice(0, 200); };
const where = (ev: MouseEvent) => { const el = (ev.target as Element).closest?.("a,button,[role=button],[data-track],[role=tab],select,summary,label") ?? (ev.target as Element); const r = el.getBoundingClientRect(); return { sel: pathTo(el), rx: r.width ? Math.max(0, Math.min(1000, Math.round(((ev.clientX - r.left) / r.width) * 1000))) : 500, ry: r.height ? Math.max(0, Math.min(1000, Math.round(((ev.clientY - r.top) / r.height) * 1000))) : 500 }; };
const at = (ev: MouseEvent) => ({ ...where(ev), ...at0(ev), v: (ev.target as Element).closest?.("[data-view]")?.getAttribute("data-view") ?? undefined });
const at0 = (ev: MouseEvent) => ({ x: Math.max(0, Math.min(1000, Math.round((ev.clientX / window.innerWidth) * 1000))), y: Math.max(0, Math.min(30000, Math.round(ev.clientY + window.scrollY))) }); // x: thousandths of the window width; y: pixels down the page, so scrolled clicks line up
const CONTROLS = "a,button,summary,label,[role=button],[role=tab],[role=link],[role=menuitem],[role=option],[role=switch],[role=checkbox],[data-track]";
const FIELDS = "input,textarea,select,[contenteditable=''],[contenteditable=true]";

const secs = () => { try { const t0 = Number(sessionStorage.getItem("pw-t0")); if (!t0) sessionStorage.setItem("pw-t0", String(Date.now())); return t0 ? Math.round((Date.now() - t0) / 1000) : 0; } catch { return 0; } };

const send = (ev: Out[]) => {
  const body = JSON.stringify({ vid: visitId(), pid: deviceId(), device: deviceOf(window.innerWidth), ev });
  try { if (!navigator.sendBeacon?.("/api/track/behavior", new Blob([body], { type: "application/json" }))) void fetch("/api/track/behavior", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {}); } catch { /* never throw */ }
};

/** The name of what was clicked: its own label, never what a person typed. */
const MAP = '[aria-label="Map of trips"], .maplibregl-map, .mapboxgl-map, .leaflet-container';
function nameOf(el: Element): string {
  const h = el as HTMLElement;
  const own = h.dataset?.track || el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("alt");
  if (own) return own;
  const text = (h.innerText || "").replace(/\s+/g, " ").trim();
  if (text && text.length <= 40) return text;
  const a = el.closest("a");
  if (a?.getAttribute("href")) { try { const u = new URL(a.href, location.href); return u.origin === location.origin ? u.pathname : `→ ${u.hostname}`; } catch { /* none */ } }
  return text.slice(0, 40) || el.tagName.toLowerCase();
}

/** For a plain container that was clicked: its tag and the named area it sits in ("div in Map of trips"), so a dead click can be found. Only fixed interface names, never typed text. */
function areaOf(el: Element): string {
  const tag = el.tagName.toLowerCase();
  for (let p: Element | null = el; p && p !== document.body; p = p.parentElement) {
    const n = p.getAttribute("aria-label") || p.getAttribute("data-track") || (p.id ? p.id : "") || p.querySelector(":scope > h1, :scope > h2, :scope > header h1, :scope > header h2")?.textContent || "";
    const t = n.replace(/\s+/g, " ").trim().slice(0, 24);
    if (t && !/\d{4,}|@/.test(t)) return p === el ? tag + " " + t : tag + " in " + t;
  }
  return tag;
}

/**
 * Notes where a visitor goes and what they click, for the admin's User journeys page. Anonymous for everyone: only a temporary
 * id that disappears when the tab closes. Only after the visitor pressed Allow is a device id added and a signed-in visit
 * linked to the account (see the notice). Only the page (ids removed), the name of the control and the time. Never what is typed, never a
 * field, nothing from /admin, nothing when Do Not Track is on, nothing from automated browsers. Renders nothing.
 */
export function VisitTracker() {
  const path = usePathname();
  const consent = useConsent();
  const on = !framed(); // pages and clicks are counted anonymously for everyone; only Allow adds a device id and the account link

  useEffect(() => { if (on) trackStep("visit"); }, [on]);

  // only after Allow: link a signed-in visit to the account
  useEffect(() => {
    if (consent !== "yes") return;
    const t = setTimeout(identifyVisit, 2000);
    return () => clearTimeout(t);
  }, [consent]);

  useEffect(() => {
    if (!on) return;
    let queue: Out[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      timer = undefined;
      if (!queue.length || !mayTrack()) { queue = []; return; }
      send(queue.slice(0, 25));
      queue = queue.slice(25);
      if (queue.length) timer = setTimeout(flush, 500);
    };
    const push = (e: Out) => { if (!mayTrack()) return; queue.push(e); timer ??= setTimeout(flush, 2500); };

    const onClick = (ev: MouseEvent) => {
      try {
        const t = ev.target as Element | null;
        if (!t || !t.closest || t.closest(FIELDS)) return;
        const c = t.closest(CONTROLS);
        if (c) { if (c.closest("[data-no-track]")) return; push({ k: "c", p: location.pathname, l: nameOf(c), s: secs(), ...at(ev) }); }
        else if (getComputedStyle(t).cursor === "pointer") push({ k: "c", p: location.pathname, l: nameOf(t), s: secs(), ...at(ev) }); // a card or row that reacts to clicks
        else if (t.closest(MAP)) return; // tapping, dragging or zooming the map is how it is used, not a click that fails
        else push({ k: "d", p: location.pathname, l: t.childElementCount === 0 ? nameOf(t) : areaOf(t), s: secs(), ...at(ev) }); // looks plain, does nothing
      } catch { /* never throw */ }
    };
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("click", onClick, true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => { document.removeEventListener("click", onClick, true); document.removeEventListener("visibilitychange", onHide); window.removeEventListener("pagehide", flush); flush(); };
  }, [on]);

  // every page opened (the app changes page without reloading, so this follows the address)
  useEffect(() => {
    if (!on || !mayTrack()) return;
    send([{ k: "v", p: path, s: secs() }]);
  }, [path, on]);

  return null;
}
