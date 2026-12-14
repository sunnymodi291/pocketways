"use client";

import { create } from "zustand";
import type { Filters } from "./assist";
import type { ChatLink } from "./chat";

export interface Bubble { id: number; /** when it was sent, for the small time under each message */ at: number; role: "user" | "assistant"; text: string; places?: string[]; filters?: Filters; /** price-check and booking buttons under an answer */ links?: ChatLink[]; error?: boolean; /** a fresh answer that is still being typed out */ typing?: boolean }

interface ChatStore {
  open: boolean;
  setOpen: (v: boolean) => void;
  messages: Bubble[];
  busy: boolean;
  push: (b: Omit<Bubble, "id" | "at">) => void;
  setBusy: (v: boolean) => void;
  /** the answer has finished typing, so it shows whole from now on */
  settle: (id: number) => void;
  /** takes one message out, for "try again" */
  drop: (id: number) => void;
  clear: () => void;
  /** swaps in a whole conversation (from the account), giving each message a fresh id */
  replaceMessages: (list: Omit<Bubble, "id">[]) => void;
}

let n = 0;
/** The chat's state lives here so the search bar, the header and the panel share it, and it survives moving between pages. */
export const useChat = create<ChatStore>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
  messages: [],
  busy: false,
  push: (b) => set((s) => ({ messages: [...s.messages, { ...b, id: ++n, at: Date.now() }].slice(-40) })),
  setBusy: (busy) => set({ busy }),
  settle: (id) => set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, typing: false } : m)) })),
  drop: (id) => set((s) => ({ messages: s.messages.filter((m) => m.id !== id) })),
  clear: () => set({ messages: [] }),
  replaceMessages: (list) => set({ messages: list.map((m) => ({ ...m, typing: false, id: ++n })) }),
}));

const KEEP = 7 * 86400_000;

/** Joins two copies of a conversation (this device's and the account's) without losing or doubling any message. */
export function mergeMessages<T extends { role: string; text: string; at: number }>(a: T[], b: T[], now = Date.now()): T[] {
  const seen = new Map<string, T>();
  for (const m of [...a, ...b]) if (now - m.at < KEEP) seen.set(`${m.role}|${m.at}|${m.text}`, m);
  return [...seen.values()].sort((x, y) => x.at - y.at).slice(-40);
}

const KEY = "pw.chat.v1";
const KEEP_MS = KEEP;

/** Brings back this device's last conversation, so a refresh doesn't lose it. Call once, in the browser. */
export function restoreChat() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as Bubble[];
    const fresh = (Array.isArray(raw) ? raw : []).filter((m) => m && typeof m.text === "string" && (m.role === "user" || m.role === "assistant") && Date.now() - m.at < KEEP_MS).map((m) => ({ ...m, typing: false }));
    n = Math.max(n, ...fresh.map((m) => m.id), 0);
    if (fresh.length && !useChat.getState().messages.length) useChat.setState({ messages: fresh });
  } catch { /* nothing saved, or storage is off */ }
  // Save on every change, without the "still typing" flag. It stays on this device only.
  return useChat.subscribe((s, prev) => {
    if (s.messages === prev.messages) return;
    try { s.messages.length ? localStorage.setItem(KEY, JSON.stringify(s.messages.map((m) => ({ ...m, typing: false })))) : localStorage.removeItem(KEY); } catch { /* storage full or off */ }
  });
}
