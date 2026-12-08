"use client";

import { useEffect } from "react";

/** Sends errors that happen in a visitor's browser to the admin's Errors page. At most 5 per page load. Renders nothing. */
export function reportError(message: string, stack = "") {
  try {
    const w = window as unknown as { __twErr?: number };
    w.__twErr = (w.__twErr ?? 0) + 1;
    if (w.__twErr > 5) return;
    const body = JSON.stringify({ message: message.slice(0, 400), stack: stack.slice(0, 3000), path: location.pathname });
    if (navigator.sendBeacon?.("/api/track/error", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/track/error", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch { /* reporting must never cause an error */ }
}

export function ErrorReporter() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      if (!e.message || /ResizeObserver loop|Script error/i.test(e.message)) return; // harmless browser noise
      reportError(e.message, e.error?.stack ?? `${e.filename}:${e.lineno}`);
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      reportError(r instanceof Error ? `${r.name}: ${r.message}` : `Unhandled rejection: ${String(r)}`, r instanceof Error ? (r.stack ?? "") : "");
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
