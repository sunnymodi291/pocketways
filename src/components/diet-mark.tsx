import { Drumstick, Leaf } from "lucide-react";
import { cn } from "@/lib/utils";

/** The veg and non-veg marks as icons (leaf, drumstick), so the app uses icons and not emoji. */
export const VegIcon = ({ className }: { className?: string }) => <Leaf aria-hidden className={cn("size-3.5 shrink-0 text-good", className)} />;
export const NonVegIcon = ({ className }: { className?: string }) => <Drumstick aria-hidden className={cn("size-3.5 shrink-0 text-bad", className)} />;

/** One line of a meal: the mark, then the dish. */
export const MealLine = ({ veg, children }: { veg: boolean; children: React.ReactNode }) => (
  <div className="flex items-start gap-1.5">
    <span className="mt-[3px]">{veg ? <VegIcon /> : <NonVegIcon />}</span>
    <span>{children}</span>
  </div>
);
