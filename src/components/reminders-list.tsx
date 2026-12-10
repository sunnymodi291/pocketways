"use client";

import { BellRing, ChevronDown, Plane, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { DeleteAll } from "@/components/delete-all";
import { Skeleton } from "@/components/ui/skeleton";
import { FareTipsCard } from "@/components/fare-tips-card";
import { PushCard } from "@/components/push-card";
import { FareHistory } from "@/components/fare-history";
import { IATA, MONTHS, destOf, fmt, originOf } from "@/lib/engine";

/** The fare key (FROM-TO-YYYY-MM) of an alert: the next time that month comes round. */
const alertKey = (x: Item) => {
  const f = IATA[x.from], t = IATA[x.destId];
  if (!f || !t || !x.month) return null;
  const now = new Date();
  const year = now.getFullYear() + (x.month < now.getMonth() + 1 ? 1 : 0);
  return `${f}-${t}-${year}-${String(x.month).padStart(2, "0")}`;
};

interface Item { id: string; kind: "trip" | "fare"; destId: string; from: string; startDate: string | null; days: number | null; month: number | null; threshold: number | null }

const when = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** The user's email reminders and fare alerts, with delete. */
export function RemindersList({ email }: { email: string }) {
  const [list, setList] = useState<Item[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const load = useCallback(() => {
    fetch("/api/me/reminders").then((r) => (r.ok ? r.json() : { reminders: [] })).then((d) => setList(d.reminders ?? [])).catch(() => setList([]));
  }, []);
  useEffect(load, [load]);

  // gone from the list at once; it comes back only if the server refuses
  const remove = async (id: string) => {
    const before = list;
    setList((l) => (l ?? []).filter((x) => x.id !== id));
    toast("Reminder deleted");
    const r = await fetch(`/api/me/reminders?id=${id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setList(before); toast("Couldn't delete it. Try again"); }
  };

  const removeAll = async () => {
    const before = list;
    setList([]);
    toast("All reminders and fare alerts deleted");
    const r = await fetch("/api/me/reminders?all=1", { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setList(before); toast("Couldn't delete them. Try again"); }
  };

  if (list === null) return <div className="px-5 py-4"><Skeleton className="h-9 w-full" /></div>;
  return (
    <>
      <FareTipsCard />
      <PushCard />
      {!list.length ? (
        <div className="px-5 py-4 text-[13px] text-muted-foreground">No reminders yet. Use <b className="text-foreground">Remind me</b> on an itinerary, or <b className="text-foreground">Email me if it drops</b> next to a live fare.</div>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((x) => (
            <li key={x.id} className="px-5 py-3">
             <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-primary">{x.kind === "trip" ? <BellRing className="size-4" /> : <Plane className="size-4" />}</span>
                <div className="min-w-0">
                  <b className="block truncate text-sm font-medium">{x.kind === "trip" ? `${destOf(x.destId)?.name ?? x.destId} trip reminder` : `Fare alert: ${originOf(x.from)?.name ?? x.from} to ${destOf(x.destId)?.name ?? x.destId}`}</b>
                  <span className="block text-xs text-muted-foreground">
                    {x.kind === "trip" && x.startDate ? `Starts ${when(x.startDate)} · emailed the day before, plus a weather heads-up if needed` : `${MONTHS[(x.month ?? 1) - 1]} · emailed if the return fare falls below ${fmt(x.threshold ?? 0)}`}
                  </span>
                </div>
              </div>
              <button type="button" onClick={() => remove(x.id)} aria-label="Delete reminder" className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-bad"><Trash2 className="size-4" /></button>
             </div>
             {x.kind === "fare" && alertKey(x) && (
               <>
                 <button type="button" onClick={() => setOpenId(openId === x.id ? null : x.id)} aria-expanded={openId === x.id} className="mt-2 ml-12 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                   Price history <ChevronDown className={"size-3.5 transition-transform " + (openId === x.id ? "rotate-180" : "")} />
                 </button>
                 {openId === x.id && <div className="mt-2 ml-12"><FareHistory fareKey={alertKey(x)!} alertAt={x.threshold ?? undefined} /></div>}
               </>
             )}
            </li>
          ))}
        </ul>
      )}
      {list.length > 1 && <DeleteAll what="reminder" count={list.length} onConfirm={removeAll} />}
      <p className="border-t border-line px-5 py-3 text-xs text-muted-foreground">Emails go to {email}. Every email has a link that stops all reminders in one click.</p>
    </>
  );
}