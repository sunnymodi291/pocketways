"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Copies text; false if the browser refuses. */
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/**
 * Feedback for copy buttons without a toast: `copied` is set for a moment after `flash(key)` so the button
 * can show a check and "Copied". Pass a key when one screen has several copy buttons.
 */
export function useCopied<K = true>(ms = 2200) {
  const [copied, setCopied] = useState<K | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = useCallback((key: K = true as K) => {
    setCopied(key);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), ms);
  }, [ms]);
  return [copied, flash] as const;
}