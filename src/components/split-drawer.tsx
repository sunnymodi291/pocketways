"use client";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SplitView } from "./split-view";

/** The cost sheet, slid in from the right so people stay on the trip page. */
export function SplitDrawer({ id, open, onOpenChange }: { id: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-[min(760px,100vw)] flex-col gap-0 overflow-y-auto border-line bg-surface p-0 sm:max-w-[760px]">
        <SheetHeader className="border-b border-line p-4 pr-12 text-left">
          <SheetTitle className="text-lg font-semibold">Split costs</SheetTitle>
          <SheetDescription className="text-xs">Who paid what and who owes whom. Friends need to sign in with Google to join.</SheetDescription>
        </SheetHeader>
        {open && <SplitView id={id} embedded />}
      </SheetContent>
    </Sheet>
  );
}
