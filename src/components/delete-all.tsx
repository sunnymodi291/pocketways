"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

/** "Delete all" with a second tap to confirm, so nobody wipes a list by accident. */
export function DeleteAll({ what, count, onConfirm }: { what: string; count: number; onConfirm: () => Promise<void> }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  useEffect(() => {
    if (step !== "confirm") return;
    const t = setTimeout(() => setStep("idle"), 4000);
    return () => clearTimeout(t);
  }, [step]);
  const click = async () => {
    if (step === "idle") return setStep("confirm");
    setStep("busy");
    try { await onConfirm(); } finally { setStep("idle"); }
  };
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
      <span className="text-xs text-muted-foreground">{count} {what}{count === 1 ? "" : "s"}</span>
      <button type="button" onClick={click} disabled={step === "busy"}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-medium text-bad transition-colors hover:border-bad disabled:opacity-60">
        {step === "busy" ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
        {step === "confirm" ? `Tap again to delete all ${count}` : `Delete all ${what}s`}
      </button>
    </div>
  );
}