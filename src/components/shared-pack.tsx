"use client";

import { ArrowLeft, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PackingList } from "@/components/packing-list";
import { Skeleton } from "@/components/ui/skeleton";
import { MONTHS, destOf, originOf } from "@/lib/engine";
import type { SharedPack } from "@/lib/pack-server";

/** The page a shared packing list opens on. The list ticks live for everyone who has the link. */
export function SharedPackView({ id }: { id: string }) {
  const [pack, setPack] = useState<SharedPack | null | false>(null);
  useEffect(() => {
    fetch(`/api/pack/${id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : false))
      .then(setPack)
      .catch(() => setPack(false));
  }, [id]);

  const d = pack ? destOf(pack.dest) : undefined;
  return (
    <main id="main" className="mx-auto max-w-[640px] px-4 py-6">
      <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Pocketways</Link>
      {pack === null ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : !pack || !d ? (
        <div className="rounded-xl border border-line bg-surface p-8 text-center">
          <h1 className="text-xl font-semibold">This list isn&apos;t available</h1>
          <p className="mt-2 text-sm text-muted-foreground">The link may be wrong, or the person who shared it deleted the list.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-line bg-surface p-4 sm:p-5">
          <h1 className="text-2xl font-semibold tracking-tight">Packing for {d.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <span>{pack.days} days in {MONTHS[pack.month - 1]}</span>
            {originOf(pack.from) && <span>· from {originOf(pack.from)!.name}</span>}
          </p>
          <p className="mt-2 mb-4 inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"><Users className="size-3.5" /> Everyone with this link ticks the same list, updated every few seconds.</p>
          <PackingList d={d} month={pack.month} days={pack.days} group={pack.group} from={pack.from} remoteId={id} />
        </div>
      )}
    </main>
  );
}
