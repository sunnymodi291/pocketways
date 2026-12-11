"use client";

import { Eye, EyeOff, Flame, MousePointerClick } from "lucide-react";
import { warm } from "./prefetch";
import { useEffect, useRef, useState } from "react";
import { Dropdown } from "@/components/kit";
import { ClearData } from "./clear-data";
import { PAGE_VIEWS, STATIC_PAGES } from "@/lib/pages";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { EmptyState, Segmented } from "./ui";

type Resp = { days: number; device: string; path: string; pages: { path: string; n: number }[]; cells: { sel: string; rx: number; ry: number; n: number }[]; total: number; max: number; targets: { dead: boolean; label: string; n: number }[] };
type Period = "7" | "30";
type Dev = "desktop" | "tablet" | "mobile";
const SIZE: Record<Dev, { w: number; h: number }> = { desktop: { w: 1280, h: 720 }, tablet: { w: 820, h: 1180 }, mobile: { w: 390, h: 844 } };
const KNOWN: string[] = [...STATIC_PAGES, ...PAGE_VIEWS]; // pages with a fixed address, always selectable (see src/lib/pages.ts)
const page = (p: string) => (p === "/" ? "Home page" : p.includes("#") ? `${p.split("#")[0] === "/" ? "Home" : p.split("#")[0]}: ${p.split("#")[1]} screen` : p);
const cache = new Map<string, Resp>();

/**
 * Where people click, drawn over the real page. Each click is stored as a position on the window, so clicks from screens of
 * any size line up. Warmer means more clicks. Clicks on things that do nothing are included, because they show what people
 * expect to be clickable.
 */
export function HeatmapsSection() {
  const [path, setPath] = useState("/");
  const [device, setDevice] = useState<Dev>("desktop");
  const [period, setPeriod] = useState<Period>("30");
  const [showPage, setShowPage] = useState(true);
  const key = `${period}:${device}:${path}`;
  const [d, setD] = useState<Resp | null | false>(() => cache.get(key) ?? null);
  const [err, setErr] = useState("");
  const [nonce, setNonce] = useState(0); // bumps after data is cleared, to load again
  useEffect(() => {
    let live = true;
    const hit = cache.get(key);
    if (hit) setD(hit);
    fetch(`/api/admin/heatmap?path=${encodeURIComponent(path)}&device=${device}&days=${period}`)
      .then(async (r): Promise<Resp | false> => { if (r.ok) return (await r.json()) as Resp; setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? ""); return false; })
      .then((j) => { if (j) cache.set(key, j); if (live) setD(j); })
      .catch(() => live && setD(false));
    return () => { live = false; };
  }, [key, path, device, period, nonce]);

  // the other screens and periods load quietly, so switching to them is instant
  useEffect(() => (d ? warm((["desktop", "tablet", "mobile"] as const).flatMap((dev) => (["7", "30"] as const).map((p) => ({ key: `${p}:${dev}:${path}`, url: `/api/admin/heatmap?path=${encodeURIComponent(path)}&device=${dev}&days=${p}` }))), cache as Map<string, unknown>) : undefined), [d, path]);

  // keep the picked page in the list even when it has no clicks yet
  const seen = new Map((d ? d.pages : []).map((p) => [p.path, p.n]));
  const pages = [...new Set([...KNOWN, ...seen.keys(), path])].map((p) => ({ path: p, n: seen.get(p) ?? 0 })).sort((a, b) => b.n - a.n || KNOWN.indexOf(a.path) - KNOWN.indexOf(b.path));
  const bar = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-56"><Dropdown label="Page" value={path} onChange={setPath} options={pages.map((p) => ({ v: p.path, label: `${page(p.path)} (${p.n})` }))} triggerClassName="h-10 rounded-xl bg-surface-2/60 px-3 text-sm" /></div>
      <Segmented<Dev> label="Screen" value={device} onChange={setDevice} options={[{ value: "desktop", label: "Desktop" }, { value: "tablet", label: "Tablet" }, { value: "mobile", label: "Mobile" }]} />
      <Segmented<Period> label="Period" value={period} onChange={setPeriod} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }]} />
      <button type="button" onClick={() => setShowPage((s) => !s)} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm hover:border-primary/60 hover:text-primary">{showPage ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {showPage ? "Hide page" : "Show page"}</button>
      <span className="ml-auto"><ClearData page={path} pageLabel={page(path)} onCleared={() => { cache.clear(); setNonce((n) => n + 1); }} /></span>
    </div>
  );

  if (d === null) return <div className="space-y-4">{bar}<Skeleton className="h-96 rounded-xl" /></div>;
  if (d === false) return <div className="space-y-4">{bar}<div className="rounded-xl border border-line bg-surface"><EmptyState icon={Flame} title="Couldn't load the heatmap" text={err || "Check that the database is connected, then reload."} /></div></div>;

  return (
    <div className="space-y-4">
      {bar}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="rounded-xl border border-line bg-surface p-3 lg:col-span-3">
          <Frame d={d} dev={device} path={path} showPage={showPage} />
          <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><span>Fewer clicks</span><i className="h-2 flex-1 rounded-full" style={{ background: "linear-gradient(to right, rgba(255,200,0,.25), rgba(255,120,0,.65), rgba(255,30,0,.9))" }} /><span>More</span></div>
        </section>
        <section className="rounded-xl border border-line bg-surface lg:col-span-2">
          <header className="border-b border-line px-4 py-3"><b className="text-sm">Most clicked here</b><span className="ml-2 text-xs text-muted-foreground tabular-nums">{d.total} clicks</span></header>
          {d.targets.length ? (
            <ul className="divide-y divide-line">
              {d.targets.map((t, i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1"><b className="block truncate font-medium">{t.label}</b>{t.dead && <span className="text-xs text-bad">does nothing</span>}</span>
                  <b className="tabular-nums">{t.n}</b>
                </li>
              ))}
            </ul>
          ) : <p className="px-4 py-8 text-center text-sm text-muted-foreground">No clicks recorded on this page for this screen yet. Positions are recorded for clicks made after this update.</p>}
        </section>
      </div>
      <p className="px-1 text-xs text-muted-foreground">Based on click positions only (no screenshots, nothing typed). The page is shown as it looks now, so older clicks can sit slightly off if the layout changed since.</p>
    </div>
  );
}

/**
 * The real page at the chosen screen size, scaled to fit, with the clicks drawn on top. Each click was stored against the
 * element it hit, so the page is loaded here, the elements are found again and the dots are drawn on them: that stays
 * accurate whatever the visitor's window size was.
 */
function Frame({ d, dev, path, showPage }: { d: Resp; dev: Dev; path: string; showPage: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, setWidth] = useState(600);
  const [dots, setDots] = useState<{ x: number; y: number; n: number }[]>([]);
  const [ready, setReady] = useState(0); // bumps each time the frame finishes loading
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el); setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const { w, h } = SIZE[dev];
  // phones and tablets are shown at a believable size, centred, instead of stretched to the full width
  const shown = Math.min(width, { desktop: 1400, tablet: 440, mobile: 280 }[dev]);
  const scale = shown / w;
  const canLoad = !path.includes(":");
  const src = path; // a screen like /#results opens straight from its address

  // find each clicked element in the page (it may still be drawing, so try a few times)
  useEffect(() => {
    const find = () => {
      const doc = frame.current?.contentDocument;
      if (!doc) return;
      const out: { x: number; y: number; n: number }[] = [];
      for (const c of d.cells) {
        try {
          const el = doc.querySelector(c.sel);
          if (!el) continue;
          const r = el.getBoundingClientRect();
          out.push({ x: r.left + (r.width * c.rx) / 1000, y: r.top + (r.height * c.ry) / 1000, n: c.n });
        } catch { /* a path this browser cannot read */ }
      }
      setDots(out);
    };
    const timers = [400, 1200, 2800, 5000].map((ms) => setTimeout(find, ms)).concat(setTimeout(find, 700));
    find();
    return () => timers.forEach(clearTimeout);
  }, [d, dev, path, ready]);

  const max = Math.max(1, ...dots.map((x) => x.n));
  const lost = d.cells.length - dots.length;
  return (
    <>
      <div ref={box} className="w-full">
        <div className={cn("relative mx-auto overflow-hidden border border-line bg-surface-2 transition-[width,height,border-radius,border-width] duration-500 ease-in-out", dev === "desktop" ? "rounded-lg" : "rounded-[1.75rem] border-2")} style={{ width: shown, height: h * scale }}>
          {canLoad && <iframe ref={frame} src={src} onLoad={() => setReady((n) => n + 1)} title={`${page(path)} as it looks now`} tabIndex={-1} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white transition-[width,height,transform] duration-500 ease-in-out" style={{ width: w, height: h, transform: `scale(${scale})`, opacity: showPage ? 1 : 0 }} />}
          {!canLoad && <div className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-muted-foreground">This page has an id in its address, so it can&apos;t be loaded to place the clicks.</div>}
          <div className="pointer-events-none absolute inset-0" style={{ filter: "blur(7px)" }} aria-hidden="true">
            {dots.map((c, i) => {
              const f = c.n / max, size = Math.max(36, shown * 0.05);
              return <i key={i} className="tw-fade absolute rounded-full" style={{ left: c.x * scale - size / 2, top: c.y * scale - size / 2, width: size, height: size, background: `rgba(${f > 0.6 ? "255,30,0" : f > 0.25 ? "255,120,0" : "255,200,0"}, ${0.35 + f * 0.55})` }} />;
            })}
          </div>
          {!d.total && <div className="absolute inset-0 grid place-items-center bg-black/35 p-3 backdrop-blur-[2px]"><span className="flex max-w-[16rem] items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-center text-sm font-medium text-foreground shadow-xl"><MousePointerClick className="size-4 shrink-0 text-primary" />No clicks recorded yet</span></div>}
        </div>
      </div>
      {lost > 0 && d.total > 0 && <p className="mt-2 text-xs text-muted-foreground">{lost} clicked {lost === 1 ? "element is" : "elements are"} not visible in the preview (for example things that only appear after a search, or on another screen size), so not drawn. They are still counted in the list.</p>}
    </>
  );
}
