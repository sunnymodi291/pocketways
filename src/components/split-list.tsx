"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, CircleAlert, EllipsisVertical, Loader2, Mail, Pencil, Plus, Receipt, Trash2, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { inr } from "@/lib/split";
import { SPLIT_WHY, SplitApiError, splitApi, splitMessage, splitOp, type GroupData, type MyGroup, type MyPerson } from "@/lib/split-client";
import { useAccount } from "@/lib/use-account";
import { useGate } from "@/lib/use-gate";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./admin/ui";
import { Header } from "./header";
import { SavedHost } from "./saved-host";

const field = "w-full rounded-lg border border-transparent bg-surface-2 px-3 py-2.5 text-sm outline-none transition-colors duration-200 focus:border-primary focus-visible:border-primary";
const label = "mb-1 block text-xs font-semibold tracking-wide text-muted-foreground uppercase";

/** Each sheet gets a colour from its name, so the list is easy to tell apart at a glance. */
const TONES = [
  { band: "bg-primary/15", icon: "bg-primary/20 text-primary" },
  { band: "bg-good/15", icon: "bg-good/20 text-good" },
  { band: "bg-blue/15", icon: "bg-blue/20 text-blue" },
  { band: "bg-warn/15", icon: "bg-warn/20 text-warn" },
  { band: "bg-bad/15", icon: "bg-bad/20 text-bad" },
];
const toneOf = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
const PERSON = ["bg-primary/15 text-primary", "bg-good/15 text-good", "bg-blue/15 text-blue", "bg-warn/15 text-warn", "bg-bad/15 text-bad"];
const Dot = ({ name, i, className }: { name: string; i: number; className?: string }) => (
  <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2 border-surface text-[11px] font-bold uppercase", PERSON[i % PERSON.length], className)}>{name.trim()[0] ?? "?"}</span>
);
const ago = (s: number) => {
  const d = Math.floor((Date.now() / 1000 - s) / 86400);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 30 ? `${d} days ago` : new Date(s * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

/** /split: my expense sheets, and a dialog to start a new one. */
export function SplitList() {
  const qc = useQueryClient();
  const router = useRouter();
  const { gate } = useGate();
  const { isSignedIn } = useAccount();
  const [starting, setStarting] = useState(false);
  const [title, setTitle] = useState("");
  const [people, setPeople] = useState("");
  const [scope, setScope] = useState<"some" | "all">("some"); // who from earlier sheets goes onto the new one
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [byName, setByName] = useState(false);
  const [renaming, setRenaming] = useState<MyGroup | null>(null); // the sheet being renamed, from its menu
  const [newTitle, setNewTitle] = useState("");
  const [deleting, setDeleting] = useState<MyGroup | null>(null);

  const list = useQuery({
    queryKey: ["my-splits"],
    queryFn: () => splitApi<MyGroup[]>(""),
    retry: (n, e) => !(e instanceof SplitApiError && typeof e.code === "number") && n < 2,
  });
  // people I have shared sheets with before, to pick from
  const known = useQuery({ queryKey: ["split-people"], queryFn: () => splitApi<MyPerson[]>("/people"), enabled: isSignedIn, staleTime: 60_000 });
  const pool = known.data ?? [];
  const picked = scope === "all" ? pool.map((p) => p.ref) : pool.filter((p) => chosen.has(p.ref)).map((p) => p.ref);
  const toggle = (ref: string) => setChosen((c) => { const n = new Set(c); if (n.has(ref)) n.delete(ref); else n.add(ref); return n; });

  const create = useMutation({
    mutationFn: () => splitApi<GroupData>("", { title, people: picked, members: people.split(/[,\n]/).map((s) => s.trim()).filter(Boolean) }),
    onSuccess: (g) => {
      qc.setQueryData(["split", g.id], g); // the new sheet opens straight away, nothing to wait for
      qc.invalidateQueries({ queryKey: ["my-splits"] });
      qc.invalidateQueries({ queryKey: ["split-people"] });
      setStarting(false);
      router.push(`/split/${g.id}`);
    },
    onError: (e) => toast(splitMessage(e)),
  });

  const rename = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => splitOp(id, { op: "renameGroup", title }),
    onMutate: ({ id, title }) => {
      qc.setQueryData<MyGroup[]>(["my-splits"], (l) => l?.map((g) => (g.id === id ? { ...g, title } : g))); // new name shows at once
      toast("Renamed");
    },
    onSuccess: (g) => {
      qc.setQueryData(["split", g.id], g);
      qc.invalidateQueries({ queryKey: ["my-splits"] });
    },
    onError: (e) => { toast(splitMessage(e)); qc.invalidateQueries({ queryKey: ["my-splits"] }); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => splitApi<{ deleted: boolean }>(`/${id}`, undefined, "DELETE"),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: ["split", id] });
      qc.invalidateQueries({ queryKey: ["split-people"] });
    },
    // the card is already gone from the list; if the server refuses, the list is read again and it comes back
    onError: (e) => { toast(splitMessage(e)); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["my-splits"] }),
  });

  const stats = useMemo(() => {
    const mine = (list.data ?? []).filter((g) => g.status === "joined");
    return { sheets: mine.length, total: mine.reduce((a, g) => a + g.total, 0), invites: (list.data ?? []).filter((g) => g.status === "invited").length };
  }, [list.data]);
  const invites = (list.data ?? []).filter((g) => g.status === "invited");
  const sheets = (list.data ?? []).filter((g) => g.status === "joined");
  const start = () => gate(SPLIT_WHY, () => setStarting(true));

  const card = (g: MyGroup) => {
    const t = toneOf(g.title);
    return (
      <li key={g.id} className="relative">
        <Link href={`/split/${g.id}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface outline-none transition-colors duration-200 hover:border-primary/60 focus-visible:border-primary">
          <span className={cn("flex items-center gap-3 px-4 py-3.5", t.band)}>
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", t.icon)}><Receipt className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[15px]">{g.title}</b>
              <span className="text-xs text-muted-foreground">{g.expenses} {g.expenses === 1 ? "expense" : "expenses"} · {ago(g.updated)}</span>
            </span>
            {g.owner ? <span aria-hidden className="size-8 shrink-0" /> : <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />}
          </span>
          <span className="flex flex-1 flex-col gap-3 p-4">
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Total spent</span>
              <b className="text-xl tabular-nums">{inr(g.total)}</b>
            </span>
            <span className="mt-auto flex items-center gap-2">
              <span className="flex -space-x-2">{g.members.slice(0, 5).map((m, i) => <Dot key={i} name={m.name} i={i} />)}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{g.members.slice(0, 3).map((m) => m.name).join(", ")}{g.people > 3 && ` +${g.people - 3}`}</span>
              {g.status === "invited" ? <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-primary-foreground">Join</span> : !g.owner && <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">Shared</span>}
            </span>
          </span>
        </Link>
        {/* only the person who made a sheet can rename or delete it */}
        {g.owner && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger aria-label={`Options for ${g.title}`} className="absolute top-3 right-3 grid size-8 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-background/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary data-[state=open]:bg-background/40 data-[state=open]:text-foreground">
              <EllipsisVertical className="size-4" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-44 rounded-xl border border-line bg-surface p-1.5 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
                <DropdownMenu.Item onSelect={() => { setNewTitle(g.title); setRenaming(g); }} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-surface-2 data-[highlighted]:text-primary"><Pencil className="size-4" /> Rename</DropdownMenu.Item>
                <DropdownMenu.Item onSelect={() => setDeleting(g)} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-bad outline-none data-[highlighted]:bg-bad/10"><Trash2 className="size-4" /> Delete</DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </li>
    );
  };

  return (
    <>
      <Header />
      <SavedHost />
      <main className="mx-auto w-full max-w-[1100px] px-4 pt-[88px] pb-16 sm:px-6 lg:px-8">
        <div className="tw-rise flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-primary uppercase"><Receipt className="size-3.5" /> Split costs</span>
            <h1 className="mt-3 text-[clamp(1.9rem,6vw,2.8rem)] leading-[1.1] font-bold tracking-tight">Who paid what?</h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">One shared sheet per trip. Friends join with a link, everyone adds what they paid, and you see who owes whom in the fewest payments.</p>
          </div>
          <Button size="lg" onClick={start}><Plus /> New sheet</Button>
        </div>

        {sheets.length > 0 && (
          <dl className="tw-rise mt-6 grid grid-cols-3 gap-2 sm:gap-3">
            {[
              [Receipt, "Sheets", String(stats.sheets)],
              [Wallet, "Spent", inr(stats.total)],
              [Mail, "Invites", String(stats.invites)],
            ].map(([Icon, k, v]) => {
              const I = Icon as typeof Receipt;
              return (
                <div key={String(k)} className="min-w-0 rounded-2xl border border-line bg-surface p-3 sm:p-4">
                  <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase sm:text-[11px]"><I className="size-3.5 shrink-0" /><span className="truncate">{String(k)}</span></dt>
                  <dd className="mt-1 text-[clamp(0.85rem,3.9vw,1.6rem)] font-bold whitespace-nowrap tabular-nums">{String(v)}</dd>
                </div>
              );
            })}
          </dl>
        )}

        <div className="mt-8" aria-live="polite">
          {list.isPending ? (
            <div className="grid gap-3 sm:grid-cols-2" aria-busy="true" aria-label="Loading your sheets">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[150px] rounded-2xl" />)}</div>
          ) : list.isError ? (
            <div className="grid place-items-center gap-2 rounded-2xl border border-line bg-surface py-10 text-center">
              <CircleAlert className="size-6 text-bad" />
              <p className="text-sm text-muted-foreground">{splitMessage(list.error)}</p>
              <Button variant="outline" size="sm" onClick={() => list.refetch()}>Retry</Button>
            </div>
          ) : !list.data.length ? (
            <div className="grid place-items-center gap-3 rounded-3xl border border-dashed border-line px-6 py-16 text-center">
              <span className="grid size-16 place-items-center rounded-2xl bg-primary/15 text-primary"><Users className="size-8" /></span>
              <b className="text-xl">Start your first sheet</b>
              <p className="max-w-sm text-sm text-muted-foreground">Name the trip, send the invite link, and add expenses as you go. No more mental maths at the end.</p>
              <Button onClick={start}><Plus /> New sheet</Button>
              <p className="text-xs text-muted-foreground">Got an invite link? Open it and tap Join.</p>
            </div>
          ) : (
            <>
              {invites.length > 0 && (
                <section aria-label="Invitations" className="mb-8">
                  <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Mail className="size-4 text-primary" /> You&apos;re invited <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] text-primary-foreground">{invites.length}</span></h2>
                  <ul className="grid gap-3 sm:grid-cols-2">{invites.map(card)}</ul>
                </section>
              )}
              {sheets.length > 0 && (
                <section aria-label="My sheets">
                  <h2 className="mb-3 text-sm font-semibold">My sheets</h2>
                  <ul className="grid gap-3 sm:grid-cols-2">{sheets.map(card)}</ul>
                </section>
              )}
            </>
          )}
        </div>
      </main>

      <Dialog open={!!renaming} onOpenChange={(o) => !o && !rename.isPending && setRenaming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle>Rename sheet</DialogTitle>
            <DialogDescription>Everyone on the sheet sees the new name.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!renaming) return;
              const t = newTitle.trim();
              if (!t) return toast("Give the sheet a title");
              if (t !== renaming.title) {
                // the card shows the new name at once; a failed save puts the list back as it was
                qc.setQueryData<MyGroup[]>(["my-splits"], (l) => l?.map((x) => (x.id === renaming.id ? { ...x, title: t } : x)));
                rename.mutate({ id: renaming.id, title: t });
              }
              setRenaming(null);
            }}
          >
            <input aria-label="Sheet name" autoFocus onFocus={(e) => e.currentTarget.select()} value={newTitle} maxLength={60} onChange={(e) => setNewTitle(e.target.value)} className={field} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRenaming(null)} disabled={rename.isPending}>Cancel</Button>
              <Button type="submit" disabled={rename.isPending || !newTitle.trim()}>{rename.isPending && <Loader2 className="tw-spin" />} Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        busy={remove.isPending}
        title={`Delete ${deleting?.title ?? "this sheet"}?`}
        text={deleting && deleting.people > 1 ? `It disappears for all ${deleting.people} people on it, with every expense and payment. This can't be undone.` : "Every expense and payment on it is removed. This can't be undone."}
        confirmLabel="Delete sheet"
        onConfirm={() => {
          if (!deleting) return;
          const id = deleting.id;
          qc.setQueryData<MyGroup[]>(["my-splits"], (l) => l?.filter((x) => x.id !== id));
          setDeleting(null);
          toast("Sheet deleted");
          remove.mutate(id);
        }}
        onCancel={() => setDeleting(null)}
      />

      <Dialog open={starting} onOpenChange={(o) => !create.isPending && setStarting(o)}>
        <DialogContent className="max-h-[92dvh] gap-5 overflow-y-auto sm:max-w-lg">
          <DialogHeader className="text-left">
            <DialogTitle className="text-xl">Start a new sheet</DialogTitle>
            <DialogDescription>Name the trip. You can invite friends with a link right after.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return toast("Give the sheet a title");
              create.mutate();
            }}
          >
            <label className="block">
              <span className={label}>Trip or group name</span>
              <input value={title} autoFocus maxLength={60} placeholder="Goa with the gang" onChange={(e) => setTitle(e.target.value)} className={field} />
            </label>

            {pool.length > 0 && (
              <fieldset>
                <legend className={label}>Invite from your other sheets</legend>
                <div role="radiogroup" aria-label="Who to include" className="mb-2 inline-flex rounded-lg bg-surface-2 p-0.5 text-xs font-medium">
                  {([["some", "Pick people"], ["all", `Everyone (${pool.length})`]] as const).map(([k, t]) => (
                    <button key={k} type="button" role="radio" aria-checked={scope === k} onClick={() => setScope(k)} className={cn("rounded-md px-3 py-1.5 transition-colors", scope === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{t}</button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pool.map((p, i) => {
                    const on = scope === "all" || chosen.has(p.ref);
                    return (
                      <button key={p.ref} type="button" aria-pressed={on} disabled={scope === "all"} onClick={() => toggle(p.ref)}
                        className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors", on ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary hover:text-foreground")}>
                        {on ? <Check className="size-3.5" /> : <Dot name={p.name} i={i} className="size-5 border-0 text-[10px]" />}{p.name}
                      </button>
                    );
                  })}
                </div>
                <span className="mt-1.5 block text-xs text-muted-foreground">They see the sheet in their list as an invitation and join with one tap.</span>
              </fieldset>
            )}

            {byName ? (
              <label className="block">
                <span className={label}>Add by name</span>
                <input value={people} autoFocus placeholder="Asha, Ravi, Meera" onChange={(e) => setPeople(e.target.value)} className={field} />
                <span className="mt-1 block text-xs text-muted-foreground">For people who won&apos;t join, like a child or a friend who pays in cash. Separate names with commas.</span>
              </label>
            ) : (
              <button type="button" onClick={() => setByName(true)} className="text-xs font-medium text-primary hover:underline">+ Add someone who won&apos;t join, by name</button>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={create.isPending}>
              {create.isPending ? <Loader2 className="tw-spin" /> : <Plus />} Create sheet
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
