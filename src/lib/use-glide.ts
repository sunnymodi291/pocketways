"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps one marker (a pill or an underline) under the chosen item of a row of options. Put `box` on the row (it must be
 * positioned), `item(i)` on each option, and draw the marker at `marker.left` with `marker.width`. It follows the row when
 * it is resized, and only glides after its first placement, so it never flies in when the page loads.
 */
export function useGlide<B extends HTMLElement = HTMLDivElement>(index: number, count: number) {
  const box = useRef<B>(null);
  const els = useRef<(HTMLElement | null)[]>([]);
  const [marker, setMarker] = useState<{ left: number; width: number } | null>(null);
  const [glide, setGlide] = useState(false);

  useEffect(() => {
    const measure = () => { const el = els.current[index]; if (el) setMarker({ left: el.offsetLeft, width: el.offsetWidth }); };
    measure();
    const raf = requestAnimationFrame(() => setGlide(true));
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [index, count]);

  const item = useCallback((i: number) => (el: HTMLElement | null) => { els.current[i] = el; }, []);
  return { box, item, marker, glide };
}