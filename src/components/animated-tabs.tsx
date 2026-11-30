"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface TabItem<T extends string> { id: T; label: string; /** a small red dot, for a tab that needs attention */ alert?: boolean; /** a small green tick, for a tab that is complete */ done?: boolean }

/**
 * The tab bar used across the app: one underline that glides to the active tab and stretches to its width, the
 * active label lifts slightly, and the content slides in from the side you are moving towards. The bar stays put and
 * the content below it scrolls.
 */
export function AnimatedTabs<T extends string>({ tabs, value, onChange, label, children, barClassName, panelClassName }: {
  tabs: TabItem<T>[]; value: T; onChange: (id: T) => void; label: string; children: React.ReactNode; barClassName?: string; panelClassName?: string;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  const dir = useRef(1); // which way the content slides in: 1 from the right, -1 from the left
  const [ind, setInd] = useState<{ left: number; width: number } | null>(null);
  const [glide, setGlide] = useState(false); // the underline only glides after its first placement
  const index = tabs.findIndex((t) => t.id === value);

  useEffect(() => {
    const measure = () => { const el = els.current[index]; if (el) setInd({ left: el.offsetLeft, width: el.offsetWidth }); };
    measure();
    const raf = requestAnimationFrame(() => setGlide(true));
    const ro = new ResizeObserver(measure);
    if (barRef.current) ro.observe(barRef.current);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [index]);

  const pick = (id: T) => {
    dir.current = tabs.findIndex((t) => t.id === id) >= index ? 1 : -1;
    onChange(id);
  };

  return (
    <>
      <div ref={barRef} role="tablist" aria-label={label}
        className={cn("relative flex shrink-0 overflow-x-auto overflow-y-hidden border-b border-line px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", barClassName)}>
        {tabs.map((t, i) => {
          const on = t.id === value;
          return (
            <button key={t.id} ref={(el) => { els.current[i] = el; }} type="button" role="tab" id={`tab-${t.id}`} aria-selected={on} aria-controls={`panel-${t.id}`} onClick={() => pick(t.id)}
              className={cn("relative flex-1 px-3 py-3 text-[13px] font-medium whitespace-nowrap transition-[color,transform] duration-200 active:scale-95", on ? "text-primary" : "text-muted-foreground hover:text-foreground")}>
              <span className={cn("inline-block transition-transform duration-300 ease-[var(--ease)]", on && "-translate-y-px scale-105")}>{t.label}</span>
              {t.alert ? <span className="absolute top-2.5 ml-1 size-1.5 rounded-full bg-bad" aria-label="needs attention" /> : t.done ? <Check className="ml-1 inline size-3 -translate-y-px text-good" aria-label="complete" /> : null}
            </button>
          );
        })}
        {ind && (
          <span aria-hidden="true" className={cn("pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-primary", glide && "transition-[transform,width] duration-300 ease-[var(--ease)]")}
            style={{ width: Math.max(0, ind.width - 16), transform: `translateX(${ind.left + 8}px)` }} />
        )}
      </div>
      {/* the content slides in sideways, so the sideways overflow is clipped and only the content scrolls up and down */}
      <div className={cn("min-h-0 flex-1 overflow-x-clip overflow-y-auto", panelClassName)}>
        <div key={value} role="tabpanel" id={`panel-${value}`} aria-labelledby={`tab-${value}`} className="tw-slide" style={{ "--dx": `${dir.current * 18}px` } as React.CSSProperties}>
          {children}
        </div>
      </div>
    </>
  );
}