"use client";

import { useEffect, useRef } from "react";
import { mergeMessages, useChat, type Bubble } from "@/lib/chat-store";
import { useAccount } from "@/lib/use-account";

const put = (messages: Bubble[]) =>
  fetch("/api/me/chat", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: messages.map(({ id: _id, typing: _t, ...m }) => m) }),
  }).catch(() => {});

/**
 * Signed-in people keep their chat with Waymate on their account, so it follows them to every device.
 * On sign-in the account's copy and this device's copy are joined (nothing is lost), then each change is saved a moment later.
 * On sign-out this device's copy is wiped, so the next person on a shared computer doesn't see it.
 */
export function ChatSync() {
  const { isLoaded, isSignedIn, user } = useAccount();
  const synced = useRef<string | null>(null);
  const wasIn = useRef(false);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn || !user) {
      if (wasIn.current) { wasIn.current = false; synced.current = null; useChat.getState().replaceMessages([]); }
      return;
    }
    wasIn.current = true;
    if (synced.current === user.id) return;
    let cancelled = false;
    (async () => {
      const r = await fetch("/api/me/chat").catch(() => null);
      if (!r?.ok || cancelled) return; // offline or not set up: stay on this device only
      const server = ((await r.json()) as { messages?: Omit<Bubble, "id">[] }).messages ?? [];
      if (cancelled) return;
      synced.current = user.id;
      const local = useChat.getState().messages.map(({ id: _id, ...m }) => m);
      const merged = mergeMessages(server, local);
      if (merged.length !== local.length || merged.some((m, i) => m.at !== local[i]?.at)) useChat.getState().replaceMessages(merged);
      if (merged.length !== server.length) void put(merged as Bubble[]); // this device had messages the account did not
    })();
    return () => { cancelled = true; };
  }, [isLoaded, isSignedIn, user]);

  // save changes a moment after they happen
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const off = useChat.subscribe((s, prev) => {
      if (s.messages === prev.messages || !synced.current) return;
      clearTimeout(t);
      t = setTimeout(() => void put(useChat.getState().messages), 1200);
    });
    return () => { off(); clearTimeout(t); };
  }, []);

  return null;
}
