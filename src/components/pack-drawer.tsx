"use client";

import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { PackingList } from "@/components/packing-list";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { MONTHS, destOf } from "@/lib/engine";
import type { SharedPack } from "@/lib/pack-server";

/** The shared packing list, slid in from the right so people stay on the trip page. */
export function PackDrawer({ id, open, onOpenChange }: { id: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [pack, setPack] = useState<SharedPack | null | false>(null);
  useEffect(() => {
    if (!open || pack) return;
    fetch(`/api/pack/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : false)).then(setPack).catch(() => setPack(false));
  }, [open, id, pack]);
  const d = pack ? destOf(pack.dest) : undefined;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-[min(520px,100vw)] flex-col gap-0 overflow-y-auto border-line bg-surface p-0 sm:max-w-[520px]">
        <SheetHeader className="border-b border-line p-4 pr-12 text-left">
          <SheetTitle className="text-lg font-semibold">{d ? `Packing for ${d.name}` : "Packing list"}</SheetTitle>
          <SheetDescription className="flex items-center gap-1.5 text-xs">
            <Users className="size-3.5 text-primary" />
            {pack ? `${pack.days} days in ${MONTHS[pack.month - 1]}. Everyone ticks the same list.` : "Everyone ticks the same list."}
          </SheetDescription>
        </SheetHeader>
        <div className="p-4">
          {pack === null ? <Skeleton className="h-80 rounded-xl" /> : !pack || !d ? <p className="text-sm text-muted-foreground">This list isn&apos;t available.</p> : (
            <PackingList d={d} month={pack.month} days={pack.days} group={pack.group} from={pack.from} remoteId={id} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
