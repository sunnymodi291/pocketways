"use client";

import { CalendarHeart } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { breakName, upcomingBreaks } from "@/lib/holidays";

const DAY = 86_400_000;

/** One quiet line under the headline: the next long weekend and how far away it is. Worked out in the browser, so it is always today's date. */
export function HomeHints() {
  const [b, setB] = useState<{ name: string; days: number; away: number } | null>(null);
  useEffect(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const next = upcomingBreaks(now, 6).find((x) => x.start.getTime() >= today);
    if (next) setB({ name: breakName(next), days: next.days, away: Math.round((next.start.getTime() - today) / DAY) });
  }, []);
  if (!b) return null;
  return (
    <Link href="/long-weekends" className="mb-3 hidden w-fit max-w-full items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/15 min-[640px]:inline-flex [@media(max-height:860px)]:!hidden">
      <CalendarHeart className="size-3.5 shrink-0" />
      <span className="truncate">{b.name} · {b.days} days off · {b.away === 0 ? "starts today" : b.away === 1 ? "tomorrow" : `in ${b.away} days`}</span>
    </Link>
  );
}
