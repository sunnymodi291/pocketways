"use client";

import { Check, CircleAlert, Copy, Loader2, Plug } from "lucide-react";
import { useState } from "react";
import { copyText, useCopied } from "@/lib/use-copied";
import { cn } from "@/lib/utils";

const HEADERS = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
const rpc = async (id: number, method: string, params?: unknown) => {
  const res = await fetch("/api/mcp", { method: "POST", headers: HEADERS, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) });
  if (!res.ok) throw new Error(res.status === 429 ? "Too many requests just now. Wait a minute and try again." : `The server answered with status ${res.status}.`);
  const text = await res.text();
  const data = JSON.parse(text.startsWith("event:") ? text.split("\ndata: ")[1].split("\n")[0] : text);
  if (data.error) throw new Error(data.error.message || "The server returned an error.");
  return data.result;
};

type State = { s: "idle" } | { s: "run" } | { s: "ok"; tools: number; version: string; ms: number } | { s: "bad"; msg: string };

/** One button that talks to the server from this page, so people see it work before they open their AI app. */
export function TestConnection() {
  const [st, setSt] = useState<State>({ s: "idle" });
  const run = async () => {
    setSt({ s: "run" });
    const t0 = performance.now();
    try {
      const init = await rpc(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "pocketways-web-test", version: "1" } });
      const list = await rpc(2, "tools/list");
      setSt({ s: "ok", tools: list.tools.length, version: String(init.serverInfo?.version ?? ""), ms: Math.round(performance.now() - t0) });
    } catch (e) {
      setSt({ s: "bad", msg: e instanceof Error ? e.message : "Could not reach the server." });
    }
  };
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={run} disabled={st.s === "run"} className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground transition-opacity duration-200 hover:opacity-90 disabled:opacity-60">
          {st.s === "run" ? <Loader2 className="size-4 animate-spin" /> : <Plug className="size-4" />}
          {st.s === "run" ? "Testing…" : "Test the connection"}
        </button>
        <span className="text-[13px]" aria-live="polite">
          {st.s === "idle" && <span className="text-muted-foreground">Checks that the server answers from your browser.</span>}
          {st.s === "ok" && <span className="inline-flex items-center gap-1.5 font-medium text-good"><Check className="size-4" />Connected: {st.tools} tools ready{st.version ? `, server ${st.version}` : ""}, {st.ms} ms</span>}
          {st.s === "bad" && <span className="inline-flex items-center gap-1.5 font-medium text-bad"><CircleAlert className="size-4" />{st.msg}</span>}
        </span>
      </div>
      {st.s === "ok" && <p className="mt-2 text-xs text-muted-foreground">The server is fine. If your AI app still does not show it, the problem is in the app’s settings: see Troubleshooting below.</p>}
    </div>
  );
}

/** Questions people can paste into their AI app, each with a Copy button. */
export function PromptList({ prompts }: { prompts: string[] }) {
  const [copied, flash] = useCopied<number>();
  return (
    <div className="space-y-2">
      {prompts.map((p, i) => (
        <div key={p} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 py-2.5 pl-4 pr-3">
          <span className="min-w-0 flex-1 text-[14px] leading-snug text-foreground">{p}</span>
          <button
            type="button"
            onClick={async () => { if (await copyText(p)) flash(i); }}
            aria-label={copied === i ? "Copied" : `Copy: ${p}`}
            className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[12px] font-medium transition-colors duration-200 hover:border-primary hover:text-primary", copied === i ? "text-primary" : "text-muted-foreground")}
          >
            {copied === i ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied === i ? "Copied" : "Copy"}
          </button>
        </div>
      ))}
    </div>
  );
}
