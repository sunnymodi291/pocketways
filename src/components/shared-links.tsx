"use client";

import { copyText, useCopied } from "@/lib/use-copied";
import { Check, Copy, ExternalLink, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { DeleteAll } from "@/components/delete-all";
import { Skeleton } from "@/components/ui/skeleton";
import { destOf, originOf } from "@/lib/engine";
import { cn } from "@/lib/utils";

interface Share { id: string; destId: string; from: string; days: number; created: number }

/** The signed-in user's public trip links, with copy and delete. */
export function SharedLinks() {
  const [list, setList] = useState<Share[] | null>(null);
  const [copied, flashCopied] = useCopied<string>();
  const load = useCallback(() => {
    fetch("/api/trips/share").then((r) => (r.ok ? r.json() : { shares: [] })).then((d) => setList(d.shares ?? [])).catch(() => setList([]));
  }, []);
  useEffect(load, [load]);

  const copy = async (id: string) => {
    if (await copyText(`${location.origin}/t/${id}`)) flashCopied(id);
    else toast("Couldn't copy. Open the link and copy it from the address bar");
  };
  // gone from the list at once; it comes back only if the server refuses
  const remove = async (id: string) => {
    const before = list;
    setList((l) => (l ?? []).filter((s) => s.id !== id));
    toast("Link deleted. It no longer opens.");
    const r = await fetch(`/api/trips/share?id=${id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setList(before); toast("Couldn't delete the link. Try again"); }
  };

  const removeAll = async () => {
    const before = list;
    setList([]);
    toast("All links deleted. None of them open any more.");
    const r = await fetch("/api/trips/share?all=1", { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setList(before); toast("Couldn't delete the links. Try again"); }
  };

  if (list === null) return <div className="px-5 py-4"><Skeleton className="h-9 w-full" /></div>;
  if (!list.length) return <div className="px-5 py-4 text-[13px] text-muted-foreground">You haven&apos;t shared any trips yet. Use <b className="text-foreground">Share link</b> on an itinerary to make one.</div>;
  return (
    <>
    <ul className="divide-y divide-line">
      {list.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="min-w-0">
            <b className="block truncate text-sm font-medium">{destOf(s.destId)?.name ?? s.destId} · {s.days} days</b>
            <span className="block text-xs text-muted-foreground">From {originOf(s.from)?.name ?? s.from} · shared {new Date(s.created * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
          </div>
          <div className="flex items-center gap-1">
            <Link href={`/t/${s.id}`} target="_blank" aria-label="Open link" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-primary"><ExternalLink className="size-4" /></Link>
            <button type="button" onClick={() => copy(s.id)} aria-label={copied === s.id ? "Copied" : "Copy link"} title={copied === s.id ? "Copied" : "Copy link"} className={cn("grid size-8 place-items-center rounded-md hover:bg-surface-2", copied === s.id ? "text-good" : "text-muted-foreground hover:text-primary")}>{copied === s.id ? <Check className="size-4" /> : <Copy className="size-4" />}</button>
            <button type="button" onClick={() => remove(s.id)} aria-label="Delete link" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-bad"><Trash2 className="size-4" /></button>
          </div>
        </li>
      ))}
    </ul>
    {list.length > 1 && <DeleteAll what="link" count={list.length} onConfirm={removeAll} />}
    </>
  );
}