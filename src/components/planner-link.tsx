"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveSession, shortHash, useTrip } from "@/lib/store";

/**
 * A link into the planner with the trip settings in the address (`/#from=…&days=…&trip=…`).
 * A plain link relies on the planner reading the address after the page changes. This also hands the settings to the
 * planner's store before leaving, so the chosen trip opens even when the planner was already open earlier in the
 * session. A normal click goes straight to the short address (`/#goa`); middle-click and "open in new tab" use the full address, which still works.
 */
export function PlannerLink({ href, onClick, ...rest }: React.ComponentProps<typeof Link>) {
  const router = useRouter();
  return (
    <Link
      href={href}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        const h = typeof href === "string" ? href : "";
        const plain = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !rest.target;
        if (!e.defaultPrevented && plain && h.startsWith("/#")) {
          // go straight to the short address (`/#goa`) so the long settings never flash in the address bar
          e.preventDefault();
          useTrip.getState().openFromHash(h.slice(1));
          const { S, selectedId } = useTrip.getState();
          saveSession(S);
          router.push("/" + shortHash(selectedId));
        }
      }}
    />
  );
}