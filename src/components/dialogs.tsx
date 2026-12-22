"use client";

import { useCopied } from "@/lib/use-copied";
import { ArrowLeftRight, Check, Copy, Download, Plus, Share2, Users, X, CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MONTHS, destOf, evaluate, guideState, originOf } from "@/lib/engine";
import { POLL_WHY } from "@/lib/poll-client";
import { makeCard, type CardInput } from "@/lib/share-card";
import { useTrip, type SavedTrip } from "@/lib/store";
import { useGate } from "@/lib/use-gate";
import { CompareMobile } from "./compare-mobile";
import { CompareTable } from "./compare-table";
import { DestIcon } from "./kit";

/* ------------------------------------------------------------ share card */
export function ShareCardDialog({ input, onClose }: { input: CardInput | null; onClose: () => void }) {
  const [imgCopied, flashImg] = useCopied();
  const holder = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!input) return;
    let dead = false;
    setState("loading");
    makeCard(input, location.host)
      .then((cv) => {
        if (dead) return;
        cv.className = "block h-auto w-auto max-h-[62vh] max-w-full rounded-xl border border-line";
        cv.setAttribute("role", "img");
        cv.setAttribute("aria-label", "Pocketways share card");
        cvRef.current = cv;
        setState("ready");
        requestAnimationFrame(() => {
          holder.current?.replaceChildren(cv);
        });
      })
      .catch((e) => {
        if (dead) return;
        setErr(e?.message || "Try again");
        setState("error");
      });
    return () => { dead = true; };
  }, [input]);

  const name = input?.kind === "trip" ? (destOf(input.trip.id)?.name.split(" & ")[0] ?? "trip") : "shortlist";
  const fname = `pocketways-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  const blob = () => new Promise<Blob | null>((res) => cvRef.current?.toBlob(res, "image/png"));
  const act = async (a: "download" | "share" | "copy") => {
    const b = await blob();
    if (!b) return;
    if (a === "download") {
      const l = document.createElement("a");
      l.href = URL.createObjectURL(b);
      l.download = fname;
      document.body.appendChild(l);
      l.click();
      l.remove();
      setTimeout(() => URL.revokeObjectURL(l.href), 4000);
      toast("Image saved");
    } else if (a === "share") {
      const file = new File([b], fname, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] }))
        navigator.share({ files: [file], title: "Pocketways", text: input?.kind === "trip" ? `${name} on Pocketways` : "My Pocketways shortlist", url: location.origin }).catch(() => {});
      else toast("Image sharing isn't available in this browser. Use Download.");
    } else if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
      navigator.clipboard.write([new ClipboardItem({ "image/png": b })]).then(() => flashImg()).catch(() => toast("Couldn't copy the image"));
    } else toast("Copying images isn't available here. Use Download.");
  };

  return (
    <Dialog open={!!input} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[min(92vh,900px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1040px,96vw)]">
        <DialogHeader className="px-[18px] pt-[18px] pb-3 text-left">
          <DialogTitle className="text-xl font-bold">Share card</DialogTitle>
          <DialogDescription className="text-[13px]">Download it or send it straight to a chat</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto px-[18px] pt-1 pb-4">
        {state === "loading" && <div className="grid place-items-center pt-1.5" aria-busy="true" aria-label="Drawing your card"><Skeleton className="aspect-[9/16] h-[min(58vh,520px)] rounded-xl" /></div>}
        {state === "error" && <div className="py-10 text-center text-sm"><CircleAlert className="mx-auto mb-2 size-6 text-bad" /><b>Couldn&apos;t draw the card</b><p className="text-muted-foreground">{err}</p></div>}
        <div ref={holder} className="grid place-items-center pt-1.5" />
        </div>
        {state === "ready" && (
          <DialogFooter className="flex-row flex-wrap gap-2 border-t border-line px-3.5 pt-3 pb-3.5 sm:justify-start">
            <Button onClick={() => act("download")}><Download /> Download image</Button>
            <Button variant="outline" onClick={() => act("share")}><Share2 /> Share</Button>
            <Button variant="outline" onClick={() => act("copy")}>{imgCopied ? <Check /> : <Copy />} {imgCopied ? "Copied" : "Copy image"}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* --------------------------------------------------------------- compare */
export function CompareTray({ onOpen }: { onOpen: () => void }) {
  const compare = useTrip((s) => s.compare);
  const toggle = useTrip((s) => s.toggleCompare);
  const clear = useTrip((s) => s.clearCompare);
  if (!compare.length) return null;
  const n = compare.length;
  return (
    <div className="tw-rise fixed inset-x-3 bottom-[88px] z-40 rounded-2xl border border-line bg-surface p-3 shadow-2xl min-[601px]:right-auto min-[601px]:left-1/2 min-[601px]:w-[420px] min-[601px]:-translate-x-1/2 min-[1101px]:bottom-6">
      <div className="mb-2.5 flex items-center justify-between">
        <p className="text-[13.5px] font-semibold">Compare <span className="ml-1 font-normal text-muted-foreground">{n} of 4 trips</span></p>
        <button type="button" onClick={clear} className="-m-1 rounded-md p-1 text-[12.5px] font-medium text-muted-foreground hover:text-foreground">Clear all</button>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {compare.map((c) => {
          const d = destOf(c.id)!;
          return (
            <div key={c.id} className="relative grid min-w-0 justify-items-center gap-1 rounded-xl border border-line bg-surface-2 px-1 py-2">
              <DestIcon d={d} className="size-5" />
              <span className="w-full truncate text-center text-[11.5px] font-medium">{d.name.split(" & ")[0]}</span>
              <button type="button" onClick={() => toggle(c.id)} aria-label={`Remove ${d.name}`} className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border border-line bg-surface text-muted-foreground hover:text-foreground"><X className="size-3" /></button>
            </div>
          );
        })}
        {Array.from({ length: 4 - n }, (_, i) => (
          <div key={i} aria-hidden className="grid place-items-center rounded-xl border border-dashed border-line py-2 text-muted-foreground"><Plus className="size-4" /></div>
        ))}
      </div>
      <Button disabled={n < 2} onClick={onOpen} className="mt-2.5 h-10 w-full rounded-xl font-semibold">{n < 2 ? "Add one more trip" : <><ArrowLeftRight /> Compare {n} trips</>}</Button>
    </div>
  );
}

export function CompareDialog({ items, month, onClose, onOpenTrip }: { items: SavedTrip[] | null; month: number; onClose: () => void; onOpenTrip: (t: SavedTrip) => void }) {
  const saved = useTrip((s) => s.saved);
  const toggleSave = useTrip((s) => s.toggleSave);
  const { gate } = useGate();
  if (!items) return null;
  const rows = items.map((it) => {
    const d = destOf(it.id)!;
    const o = originOf(it.from)!;
    return { it, d, o, r: evaluate(guideState({ from: it.from, days: it.days, travelers: it.travelers || 2, stay: it.stay || "budget", month }), d) };
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[min(92vh,900px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1040px,96vw)] max-[600px]:top-0 max-[600px]:left-0 max-[600px]:h-dvh max-[600px]:max-h-dvh max-[600px]:max-w-full max-[600px]:translate-x-0 max-[600px]:translate-y-0 max-[600px]:rounded-none max-[600px]:border-0">
        <DialogHeader className="px-[18px] pt-[18px] pb-3 text-left">
          <DialogTitle className="text-xl font-bold">Compare trips</DialogTitle>
          <DialogDescription className="text-[13px]">{rows.length} trips · {MONTHS[month - 1]}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto px-[18px] pb-4 max-[600px]:pt-1 max-[600px]:px-3">
          <div className="min-[601px]:hidden">
            <CompareMobile rows={rows} month={month} savedIds={saved.map((s) => s.id)} onSave={toggleSave} onOpen={onOpenTrip} />
          </div>
          <div className="max-[600px]:hidden">
            <CompareTable rows={rows} month={month} savedIds={saved.map((s) => s.id)} onSave={toggleSave} onOpen={onOpenTrip} />
          </div>
        </div>
        <DialogFooter className="flex-row flex-wrap gap-2 border-t border-line px-3.5 pt-3 pb-3.5 sm:justify-start">
          <Button className="max-[600px]:flex-1" onClick={() => gate(POLL_WHY, () => { onClose(); useTrip.getState().openPollDraft(items); })}><Users /> Let friends vote</Button>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
