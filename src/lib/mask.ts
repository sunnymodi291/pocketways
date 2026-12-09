/** Hides most of a personal detail so a list can be read without exposing it. The full value is fetched one at a time, on request. */
export const maskName = (n: string) => n.split(/\s+/).filter(Boolean).map((w) => `${w[0]}•••`).join(" ");

export function maskEmail(e: string): string {
  if (!e) return "";
  const [local = "", domain = ""] = e.split("@");
  const dom = domain.replace(/^([^.])[^.]*/, "$1•••");
  return `${local[0] ?? ""}•••${domain ? "@" + dom : ""}`;
}
