"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Backpack, Check, Flame, Heart, Lightbulb, MessageSquare, RotateCcw, Smile, ThumbsUp, Trash2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useGate } from "@/lib/use-gate";
import { EMOJIS, MAX_BODY_CHARS, groupByDay, relativeTime, type Kind, type SocialComment, type SocialData } from "@/lib/trip-social-shared";
import { cn } from "@/lib/utils";
import { Dropdown } from "./kit";

/** Reactions are stored as these keys; the page shows an icon for each, never the emoji. */
const REACTION: Record<(typeof EMOJIS)[number], { Icon: LucideIcon; name: string }> = {
  "👍": { Icon: ThumbsUp, name: "Like" },
  "❤️": { Icon: Heart, name: "Love" },
  "😍": { Icon: Smile, name: "Smile" },
  "🔥": { Icon: Flame, name: "Fire" },
  "🎒": { Icon: Backpack, name: "Pack your bags" },
};

const WHY = { title: "Sign in to join in", description: "React, comment or suggest a change on this trip. Reading it never needs an account." };
const key = (id: string) => ["trip-social", id];

/** Talks to /api/trips/:id/...; throws the server's message so it can be shown as a toast. */
async function call<T>(id: string, path: string, method = "GET", body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/trips/${id}/${path}`, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  } catch { throw new Error("You're offline"); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof data.error === "string" ? data.error : "Something went wrong");
  return data as T;
}

const useSocial = (id: string) => useQuery({ queryKey: key(id), queryFn: () => call<SocialData>(id, "comments"), retry: 1, staleTime: 15_000 });

/** For the top of the page: shows only to the trip owner, and only while something is waiting. */
export function OpenSuggestions({ tripId }: { tripId: string }) {
  const { data } = useSocial(tripId);
  if (!data?.owner || !data.openSuggestions) return null;
  const n = data.openSuggestions;
  return (
    <a href="#feedback" className="mt-3 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[12.5px] font-medium text-primary transition-colors hover:bg-primary/15">
      <Lightbulb className="size-3.5" aria-hidden /> {n} open {n === 1 ? "suggestion" : "suggestions"} on your trip
    </a>
  );
}

export function TripSocial({ tripId, days }: { tripId: string; days: number }) {
  const qc = useQueryClient();
  const { gate } = useGate();
  const { data, isPending, isError } = useSocial(tripId);
  const [kind, setKind] = useState<Kind>("comment");
  const [text, setText] = useState("");
  const [day, setDay] = useState("");

  const react = useMutation({
    mutationFn: (emoji: string) => call<Pick<SocialData, "reactions" | "myReactions">>(tripId, "reactions", "POST", { emoji }),
    onMutate: async (emoji) => {
      await qc.cancelQueries({ queryKey: key(tripId) });
      const prev = qc.getQueryData<SocialData>(key(tripId));
      if (prev) {
        const on = prev.myReactions.includes(emoji);
        qc.setQueryData<SocialData>(key(tripId), {
          ...prev,
          myReactions: on ? prev.myReactions.filter((e) => e !== emoji) : [...prev.myReactions, emoji],
          reactions: { ...prev.reactions, [emoji]: Math.max(0, (prev.reactions[emoji] ?? 0) + (on ? -1 : 1)) },
        });
      }
      return { prev };
    },
    onError: (e, _v, ctx) => { toast(e.message); if (ctx?.prev) qc.setQueryData(key(tripId), ctx.prev); },
    onSettled: () => { if (qc.isMutating({ mutationKey: ["trip-react", tripId] }) <= 1) qc.invalidateQueries({ queryKey: key(tripId) }); },
    mutationKey: ["trip-react", tripId],
    scope: { id: `trip-react-${tripId}` }, // quick taps are saved in order
  });

  const post = useMutation({
    mutationFn: () => call<SocialComment>(tripId, "comments", "POST", { body: text, kind, day: day ? Number(day) : null }),
    onSuccess: (c) => {
      setText("");
      // the new note shows straight away from the server's answer; the background check only catches up with others
      qc.setQueryData<SocialData>(key(tripId), (old) => (old ? { ...old, comments: [...old.comments, c], openSuggestions: old.openSuggestions + (c.kind === "suggestion" && c.status === "open" ? 1 : 0) } : old));
      qc.invalidateQueries({ queryKey: key(tripId) });
      toast(kind === "suggestion" ? "Suggestion sent" : "Comment posted");
    },
    onError: (e) => toast(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: number) => call(tripId, `comments/${id}`, "DELETE"),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: key(tripId) });
      const prev = qc.getQueryData<SocialData>(key(tripId));
      qc.setQueryData<SocialData>(key(tripId), (old) => (old ? { ...old, comments: old.comments.filter((c) => c.id !== id) } : old));
      return { prev };
    },
    onError: (e, _id, ctx) => { toast(e.message); if (ctx?.prev) qc.setQueryData(key(tripId), ctx.prev); },
    onSettled: () => qc.invalidateQueries({ queryKey: key(tripId) }),
  });
  const setStatus = useMutation({
    mutationFn: (v: { id: number; status: "open" | "done" }) => call(tripId, `comments/${v.id}`, "PATCH", { status: v.status }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key(tripId) });
      const prev = qc.getQueryData<SocialData>(key(tripId));
      qc.setQueryData<SocialData>(key(tripId), (old) => {
        if (!old) return old;
        const comments = old.comments.map((c) => (c.id === v.id ? { ...c, status: v.status } : c));
        return { ...old, comments, openSuggestions: comments.filter((c) => c.kind === "suggestion" && c.status === "open").length };
      });
      return { prev };
    },
    onError: (e, _v, ctx) => { toast(e.message); if (ctx?.prev) qc.setQueryData(key(tripId), ctx.prev); },
    onSettled: () => qc.invalidateQueries({ queryKey: key(tripId) }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || post.isPending) return;
    gate(WHY, () => post.mutate());
  };
  const left = MAX_BODY_CHARS - text.length;
  const label = (d: number | null) => (d === null ? "Whole trip" : `Day ${d}`);

  return (
    <section id="feedback" aria-labelledby="feedback-h" className="mt-10 scroll-mt-24">
      <h2 id="feedback-h" className="mb-3 text-xl font-semibold tracking-tight">Reactions and comments</h2>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Reactions">
        {EMOJIS.map((e) => {
          const mine = data?.myReactions.includes(e) ?? false;
          return (
            <button
              key={e}
              type="button"
              aria-pressed={mine}
              aria-label={`${REACTION[e].name} ${data?.reactions[e] ?? 0}`}
              onClick={() => gate(WHY, () => react.mutate(e))}
              className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                mine ? "border-primary bg-primary/15 text-primary" : "border-line bg-surface text-muted-foreground hover:border-primary/50")}
            >
              {(() => { const I = REACTION[e].Icon; return <I aria-hidden className={cn("size-4", mine && "fill-current")} />; })()}
              <span className="min-w-3 text-[13px] font-medium tabular-nums">{data?.reactions[e] ?? 0}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={submit} className="mt-5 rounded-xl border border-line bg-surface p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Type of note" className="inline-flex rounded-lg border border-line p-0.5">
            {([["comment", "Comment", MessageSquare], ["suggestion", "Suggest a change", Lightbulb]] as const).map(([k, name, Icon]) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
                className={cn("inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", kind === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                <Icon className="size-3.5" aria-hidden /> {name}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2 text-[13px] text-muted-foreground">
            About
            <div className="w-36">
              <Dropdown label="About" value={day || "0"} onChange={(v) => setDay(v === "0" ? "" : v)}
                options={[{ v: "0", label: "Whole trip" }, ...Array.from({ length: days }, (_, i) => ({ v: String(i + 1), label: `Day ${i + 1}` }))]} triggerClassName="h-8 bg-background text-[13px]" />
            </div>
          </div>
        </div>
        <label htmlFor="trip-note" className="sr-only">{kind === "suggestion" ? "Your suggestion" : "Your comment"}</label>
        <textarea
          id="trip-note"
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX_BODY_CHARS))}
          rows={3}
          maxLength={MAX_BODY_CHARS}
          placeholder={kind === "suggestion" ? "e.g. Swap day 2 lunch for a thali place" : "Say something about this trip"}
          className="w-full resize-y rounded-lg border border-line bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className={cn("text-xs tabular-nums", left < 50 ? "text-primary" : "text-muted-foreground")} aria-live="polite">{left} left</span>
          <Button type="submit" size="sm" disabled={!text.trim() || post.isPending}>{kind === "suggestion" ? "Send suggestion" : "Post comment"}</Button>
        </div>
      </form>

      <div className="mt-5" aria-live="polite">
        {isPending ? (
          <div className="space-y-3" aria-busy="true"><Skeleton className="h-16 w-full rounded-xl" /><Skeleton className="h-16 w-full rounded-xl" /></div>
        ) : isError || !data ? (
          <p className="text-sm text-muted-foreground">Comments could not be loaded right now.</p>
        ) : data.comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No comments yet. Be the first.</p>
        ) : (
          groupByDay(data.comments).map((g) => (
            <div key={g.day ?? "all"} className="mb-5">
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label(g.day)}</h3>
              <ul className="space-y-2.5">
                {g.items.map((c) => (
                  <li key={c.id} className="rounded-xl border border-line bg-surface p-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                      <span className="font-semibold">{c.name}</span>
                      <span className="text-muted-foreground">{relativeTime(c.created)}</span>
                      {c.day !== null && <span className="rounded-full border border-line px-2 py-px text-[11px] text-muted-foreground">Day {c.day}</span>}
                      {c.kind === "suggestion" && (
                        <>
                          <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-px text-[11px] font-medium text-primary">Suggestion</span>
                          <span className={cn("rounded-full border px-2 py-px text-[11px] font-medium", c.status === "done" ? "border-line text-muted-foreground" : "border-primary/40 text-primary")}>{c.status === "done" ? "Done" : "Open"}</span>
                        </>
                      )}
                      <span className="ml-auto flex items-center gap-1">
                        {data.owner && c.kind === "suggestion" && (
                          <Button type="button" variant="ghost" size="xs" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: c.id, status: c.status === "done" ? "open" : "done" })}>
                            {c.status === "done" ? <><RotateCcw /> Reopen</> : <><Check /> Mark done</>}
                          </Button>
                        )}
                        {(c.mine || data.owner) && (
                          <Button type="button" variant="ghost" size="icon-xs" aria-label={`Delete comment by ${c.name}`} disabled={remove.isPending} onClick={() => remove.mutate(c.id)}><Trash2 /></Button>
                        )}
                      </span>
                    </div>
                    {/* plain text only: React escapes it, and whitespace-pre-wrap keeps the writer's line breaks */}
                    <p className="mt-1.5 text-sm break-words whitespace-pre-wrap">{c.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
