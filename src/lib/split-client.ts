"use client";

import type { MyGroup, MyPerson } from "./split-server";
import type { GroupBody, Op } from "./split";

/** What the sign-in popup says when someone tries to start a sheet without an account. */
export const SPLIT_WHY = { title: "Sign in to split costs", description: "Start a shared expense sheet, send the link, and everyone adds what they paid. Friends who open the link sign in first, so every entry has a name." };

/** The sheet as the pages receive it (no account ids). */
export interface GroupData extends GroupBody {
  id: string;
  title: string;
  created: number;
  updated: number;
  rev: number;
  /** the viewer made this sheet, so they can rename or delete it */
  owner: boolean;
  /** which member is the viewer (they joined, or said "this is me"), if any */
  me: string | null;
  /** the member the creator named the viewer as, when the viewer has not joined yet */
  invitedAs: string | null;
  /** the creator's name on the sheet */
  ownerName: string | null;
  /** the member that is the creator, for the "Owner" tag */
  ownerMember: string | null;
}
export type { MyGroup, MyPerson };

export class SplitApiError extends Error {
  code: number | "net";
  constructor(code: number | "net", message: string) {
    super(message);
    this.code = code;
  }
}

export async function splitApi<T = GroupData>(path: string, body?: unknown, method?: "POST" | "PATCH" | "DELETE"): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api/split" + path, body ? { method: method ?? "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : method ? { method } : undefined);
  } catch {
    throw new SplitApiError("net", "You're offline");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new SplitApiError(r.status, data.error || "Something went wrong");
  return data as T;
}

/** One change to a sheet; the answer is the whole updated sheet. */
export const splitOp = (id: string, op: Op | Record<string, unknown>) => splitApi<GroupData>(`/${id}`, op, "PATCH");

export const splitMessage = (e: unknown) =>
  e instanceof SplitApiError ? (e.code === 404 ? "This sheet doesn't exist (or the link is wrong)." : e.message) : "Something went wrong";

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
