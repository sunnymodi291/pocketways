/** Facts the legal pages quote. Edit here, not in the pages. */
export const LEGAL = {
  product: "Pocketways",
  /** Who runs the service. Set NEXT_PUBLIC_OPERATOR_NAME in the environment (not in the repo) to show a name. */
  operator: process.env.NEXT_PUBLIC_OPERATOR_NAME || "Pocketways",
  /** Shown as the contact and grievance address. Set NEXT_PUBLIC_CONTACT_EMAIL in the environment. */
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "",
  /** When these documents last changed in substance. */
  updated: "27 November 2026",
  effective: "27 November 2026",
  jurisdiction: "India",
  /** How long poll data is kept (see src/lib/poll.ts). */
  pollRetentionDays: 60,
  /** How long recorded pages and clicks (journeys, heatmaps, retention) are kept before they are removed automatically. One number, read everywhere. */
  visitRetentionDays: 30,
} as const;
