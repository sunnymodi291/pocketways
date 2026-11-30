"use client";

import Link from "next/link";
import { useTrip } from "@/lib/store";

/**
 * A link into the planner with the trip settings in the address (`/#from=…&days=…&trip=…`).
 * A plain link relies on the planner reading the address after the page changes. This also hands the settings to the
 * planner's store before leaving, so the chosen trip opens even when the planner was already open earlier in the
 * session. Middle-click and "open in new tab" still work, because the address carries the same settings.
 */
export function PlannerLink({ href, onClick, ...rest }: React.ComponentProps<typeof Link>) {
  return (
    <Link
      href={href}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        const h = typeof href === "string" ? href : "";
        const plain = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !rest.target;
        if (!e.defaultPrevented && plain && h.startsWith("/#")) useTrip.getState().openFromHash(h.slice(1));
      }}
    />
  );
}