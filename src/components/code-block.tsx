"use client";

import { Check, Copy } from "lucide-react";
import { copyText, useCopied } from "@/lib/use-copied";

/** A block of code or config with a Copy button in the corner. */
export function CodeBlock({ children }: { children: string }) {
  const [copied, flash] = useCopied();
  return (
    <div className="group relative">
      <pre className="overflow-x-auto rounded-xl border border-line bg-surface-2 p-3.5 pr-24 text-[12.5px] leading-relaxed text-foreground"><code>{children}</code></pre>
      <button
        type="button"
        onClick={async () => { if (await copyText(children)) flash(); }}
        aria-label={copied ? "Copied" : "Copy to clipboard"}
        className="absolute right-2.5 top-2.5 inline-flex h-7 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[12px] font-medium text-muted-foreground transition-colors duration-200 hover:border-primary hover:text-primary"
      >
        {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
        <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
}
