import { toast } from "sonner";

/** Where each kind of thing the traveller creates can be managed later. */
export const MANAGE = {
  reminders: { href: "/account#reminders", where: "Account → Email reminders" },
  shares: { href: "/account#shares", where: "Account → Shared links" },
} as const;

/** A confirmation that also says where to manage the thing, with a button that goes there. */
export function manageToast(message: string, kind: keyof typeof MANAGE, go: (href: string) => void) {
  const m = MANAGE[kind];
  toast(message, {
    description: `Manage or stop it any time in ${m.where}.`,
    action: { label: "Manage", onClick: () => go(m.href) },
    duration: 8000,
  });
}