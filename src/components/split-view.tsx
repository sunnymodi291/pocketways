"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft, ArrowRight, ArrowUpRight, BedDouble, Bus, Check, CircleAlert, CircleEllipsis, Copy, HandCoins, Link2, Loader2, Mountain, PartyPopper,
  Pencil, Plus, Receipt, Search, ShoppingBag, Trash2, UserCheck, UserPlus, Utensils, Wallet, X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { waUrl } from "@/lib/links";
import { CATEGORIES, MAX_MEMBERS, balances, inr, owedBy, parseDecimal, settlePlan, settleText, summarize, type Category, type Expense } from "@/lib/split";
import { SplitApiError, splitApi, splitMessage, splitOp, todayIso, type GroupData, type MyGroup } from "@/lib/split-client";
import { useAccount } from "@/lib/use-account";
import { copyText, useCopied } from "@/lib/use-copied";
import { cn } from "@/lib/utils";
import { Segmented } from "./admin/ui";
import { WhatsAppIcon } from "./brand-icons";
import { DonutChart } from "./charts";
import { Header } from "./header";
import { Dropdown } from "./kit";
import { SavedHost } from "./saved-host";
import { CATEGORY_LABEL, SplitExpenseDialog } from "./split-expense-dialog";

/** One colour and icon per category, used on the list, the chart and the filters, so a category looks the same everywhere. */
const CAT: Record<Category, { icon: React.ComponentType<{ className?: string }>; tile: string; stroke: string; fill: string; dot: string }> = {
  food: { icon: Utensils, tile: "bg-primary/15 text-primary", stroke: "stroke-primary", fill: "fill-primary", dot: "bg-primary" },
  stay: { icon: BedDouble, tile: "bg-blue/15 text-blue", stroke: "stroke-blue", fill: "fill-blue", dot: "bg-blue" },
  transport: { icon: Bus, tile: "bg-warn/15 text-warn", stroke: "stroke-warn", fill: "fill-warn", dot: "bg-warn" },
  activities: { icon: Mountain, tile: "bg-good/15 text-good", stroke: "stroke-good", fill: "fill-good", dot: "bg-good" },
  shopping: { icon: ShoppingBag, tile: "bg-bad/15 text-bad", stroke: "stroke-bad", fill: "fill-bad", dot: "bg-bad" },
  other: { icon: CircleEllipsis, tile: "bg-surface-2 text-muted-foreground", stroke: "stroke-muted-foreground", fill: "fill-muted-foreground", dot: "bg-muted-foreground" },
};
const MODE_WORD = { equal: "equally", exact: "by amount", percent: "by percent", shares: "by shares" } as const;

/** A round badge with someone's initial. The colour follows their place in the list, so a person looks the same everywhere. */
const TONES = ["bg-primary/15 text-primary", "bg-good/15 text-good", "bg-blue/15 text-blue", "bg-warn/15 text-warn", "bg-bad/15 text-bad"];
function Avatar({ name, i, className }: { name: string; i: number; className?: string }) {
  return <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold uppercase", TONES[i % TONES.length], className)}>{name.trim()[0] ?? "?"}</span>;
}

const dayLabel = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((t.getTime() - d.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
};
const field = "min-w-0 flex-1 rounded-lg border border-transparent bg-surface-2 px-3 py-2 text-sm outline-none transition-colors duration-200 focus:border-primary";
const panel = "rounded-2xl border border-line bg-surface";

function Skel() {
  return (
    <div aria-busy="true" aria-label="Loading the sheet" className="space-y-5">
      <div className="space-y-3"><Skeleton className="h-[30px] w-2/3 max-w-md" /><Skeleton className="h-6 w-40" /></div>
      <Skeleton className="h-44 rounded-3xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="space-y-2.5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[72px] rounded-2xl" />)}</div>
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}

/** A ring chart of spending by category (Recharts), in the same colours as the list and the filters. */
function Donut({ parts }: { parts: { category: Category; amount: number }[] }) {
  return <DonutChart label="Spending by category" format={(n) => inr(Math.round(n))} parts={parts.map((p) => ({ name: CATEGORY_LABEL[p.category], value: p.amount, fill: CAT[p.category].fill }))} />;
}

type Aside = "settle" | "balances" | "spend" | "people";

/** /split/[id]: one shared expense sheet. */
/** `embedded`: shown inside a side drawer (no site header, back link or page padding). */
export function SplitView({ id, embedded = false }: { id: string; embedded?: boolean }) {
  const qc = useQueryClient();
  const router = useRouter();
  const { user } = useAccount();
  const key = useMemo(() => ["split", id], [id]);
  const [linkCopied, flashLink] = useCopied();
  const [textCopied, flashText] = useCopied();
  const [editing, setEditing] = useState<Expense | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null); // two taps to delete: the id waiting for its second tap
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [manual, setManual] = useState(false); // the "add someone without the app" form is folded away until asked for
  const [invite, setInvite] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category | "all">("all");
  const [aside, setAside] = useState<Aside>("settle");
  const [budgetEdit, setBudgetEdit] = useState<string | null>(null); // the budget being typed, or null when the form is folded away
  const [onExpenses, setOnExpenses] = useState(true); // on a phone the expenses and the side panels take turns

  const query = useQuery({
    queryKey: key,
    queryFn: () => splitApi<GroupData>(`/${id}`),
    // friends add things while you look: refresh quietly, but never while one of my own changes is being saved
    refetchInterval: () => (qc.isMutating({ mutationKey: ["split-op", id] }) ? false : 6000),
    retry: (n, e) => !(e instanceof SplitApiError && typeof e.code === "number") && n < 2,
  });

  const op = useMutation({
    mutationKey: ["split-op", id],
    scope: { id: `split-${id}` }, // quick taps are sent one after another
    mutationFn: ({ body }: { body: Record<string, unknown>; ok?: string }) => splitOp(id, body),
    onSuccess: (g, v) => {
      qc.setQueryData(key, g);
      qc.invalidateQueries({ queryKey: ["my-splits"] });
      qc.invalidateQueries({ queryKey: ["split-people"] });
      if (v.ok) toast(v.ok);
    },
    onError: (e) => { toast(splitMessage(e)); qc.invalidateQueries({ queryKey: key }); },
  });
  const run = (body: Record<string, unknown>, ok?: string, done?: () => void) => op.mutate({ body, ok }, { onSuccess: done });

  const [confirmDelete, setConfirmDelete] = useState(false);
  const del = useMutation({
    mutationFn: () => splitApi<{ deleted: boolean }>(`/${id}`, undefined, "DELETE"),
    onMutate: () => {
      // leave the sheet at once; the list is read again when the server answers
      qc.setQueryData<MyGroup[]>(["my-splits"], (l) => l?.filter((x) => x.id !== id));
      toast("Sheet deleted");
      if (embedded) location.reload(); else router.push("/split");
    },
    onSuccess: () => qc.removeQueries({ queryKey: key }),
    onError: (e) => { toast(splitMessage(e)); setConfirmDelete(false); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["my-splits"] }),
  });

  const g = query.data;
  // Opening an invite link joins straight away when there is nothing to choose: the person was added by name,
  // or every name on the sheet is already taken. Otherwise they pick who they are below.
  const autoJoin = useRef(false);
  useEffect(() => {
    if (!g || g.me || autoJoin.current) return;
    if (g.invitedAs || g.members.every((m) => m.joined)) {
      autoJoin.current = true;
      op.mutate({ body: { op: "joinSelf" }, ok: "You joined this sheet" });
    }
  });
  useEffect(() => { if (confirm) { const t = setTimeout(() => setConfirm(null), 4000); return () => clearTimeout(t); } }, [confirm]);

  const view = useMemo(() => {
    if (!g) return null;
    const bal = balances(g);
    const ix = (m: string) => Math.max(0, g.members.findIndex((x) => x.id === m));
    return { bal, plan: settlePlan(bal), sum: summarize(g, g.me), name: (m: string) => g.members.find((x) => x.id === m)?.name ?? "Someone", ix };
  }, [g]);

  const url = typeof location !== "undefined" ? location.href : "";
  const byDate = <T extends { date: string; created: number }>(list: T[]) => [...list].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.created - a.created));
  const sorted = useMemo(() => (g ? byDate(g.expenses) : []), [g]);
  const payments = useMemo(() => (g ? byDate(g.settlements) : []), [g]);
  const shown = useMemo(() => {
    if (!g || !view) return [];
    const needle = q.trim().toLowerCase();
    return sorted.filter((e) => (cat === "all" || e.category === cat) && (!needle || `${e.title} ${e.note} ${e.paidBy.map((p) => view.name(p.member)).join(" ")}`.toLowerCase().includes(needle)));
  }, [g, view, sorted, q, cat]);
  const groups = useMemo(() => {
    const out: { date: string; items: Expense[]; total: number }[] = [];
    for (const e of shown) {
      const last = out[out.length - 1];
      if (last && last.date === e.date) { last.items.push(e); last.total += e.amount; }
      else out.push({ date: e.date, items: [e], total: e.amount });
    }
    return out;
  }, [shown]);

  const goAside = (a: Aside) => { setAside(a); setOnExpenses(false); };
  const share = async () => { if (await copyText(url)) flashLink(); else toast("Couldn't copy"); };
  const whatsapp = () => g && window.open(waUrl(`Let's split the costs for ${g.title}. Join and add what you paid ⬇\n${url}`), "_blank", "noopener");

  /* ---------------- pieces ---------------- */

  /** The trip budget: a bar of what is spent against it, or a quiet way to set one. Anyone on the sheet can set it. */
  const budgetBlock = (g: GroupData, v: NonNullable<typeof view>) => {
    const budget = g.budget ?? 0;
    const spent = v.sum.total;
    const over = budget > 0 && spent > budget;
    const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
    const save = () => {
      const n = parseDecimal(budgetEdit ?? "");
      if (n === null) { toast("Type the budget as a number, like 25000"); return; }
      run({ op: "setBudget", amount: n }, n ? "Budget saved" : "Budget removed", () => setBudgetEdit(null));
    };
    if (budgetEdit !== null) {
      return (
        <form className="mt-5 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <label className="flex min-w-0 flex-1 basis-48 items-center gap-2 rounded-lg border border-line bg-surface px-3 focus-within:border-primary">
            <span className="text-sm text-muted-foreground">₹</span>
            <input autoFocus inputMode="decimal" aria-label="Trip budget in rupees" placeholder="Total budget for the trip" value={budgetEdit} onChange={(e) => setBudgetEdit(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setBudgetEdit(null); }} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <Button type="submit" size="sm" disabled={op.isPending}><Check /> Save</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setBudgetEdit(null)}>Cancel</Button>
        </form>
      );
    }
    if (!budget) {
      return (
        <button type="button" onClick={() => setBudgetEdit("")} className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><Wallet className="size-4" /> Set a trip budget</button>
      );
    }
    return (
      <div className="mt-5 rounded-2xl bg-surface/60 p-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"><Wallet className="size-3.5" /> Trip budget {inr(budget)}</span>
          <b className={cn("text-sm tabular-nums", over ? "text-bad" : "text-good")}>{over ? `${inr(spent - budget)} over` : `${inr(budget - spent)} left`}</b>
        </div>
        <div role="progressbar" aria-label="Budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2">
          <i className={cn("block h-full rounded-full transition-[width] duration-500", over ? "bg-bad" : pct >= 85 ? "bg-warn" : "bg-good")} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
          <span>{inr(spent)} spent · {pct}%{!over && pct >= 85 && " · nearly used up"}</span>
          <button type="button" onClick={() => setBudgetEdit(String(budget / 100))} className="font-medium text-primary hover:underline">Change</button>
        </p>
      </div>
    );
  };

  const hero = (g: GroupData, v: NonNullable<typeof view>) => {
    const mine = g.me ? v.bal.find((b) => b.id === g.me) : null;
    const net = mine?.net ?? 0;
    const tone = !mine ? "neutral" : net > 0 ? "good" : net < 0 ? "bad" : "neutral";
    const lines = g.me ? v.plan.filter((t) => t.from === g.me || t.to === g.me) : [];
    return (
      <section aria-label="Your balance" className={cn("overflow-hidden rounded-3xl border p-5 sm:p-6", tone === "good" ? "border-good/40 bg-good/10" : tone === "bad" ? "border-bad/40 bg-bad/10" : "border-line bg-surface")}>
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <div className="min-w-0">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{mine ? (net > 0 ? "You are owed" : net < 0 ? "You owe" : "Your balance") : "Total spent"}</span>
            <b className={cn("mt-1 block text-[clamp(2.2rem,9vw,3.4rem)] leading-none font-bold tracking-tight tabular-nums", tone === "good" && "text-good", tone === "bad" && "text-bad")}>
              {mine ? inr(Math.abs(net)) : inr(v.sum.total)}
            </b>
            <p className="mt-2 text-sm text-muted-foreground">
              {!mine ? "Join the sheet to see what you owe or are owed."
                : net === 0 ? (g.expenses.length ? "You don't owe anything and nobody owes you." : "Add the first expense to get started.")
                : lines.map((t) => (t.from === g.me ? `You pay ${v.name(t.to)} ${inr(t.amount)}` : `${v.name(t.from)} pays you ${inr(t.amount)}`)).join(" · ")}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-x-5 gap-y-1 text-sm md:text-right">
            {[
              ["Total spent", inr(v.sum.total)],
              ["Your share", mine && v.sum.yourShare !== null ? inr(v.sum.yourShare) : "–"],
              ["You paid", mine ? inr(mine.paid) : "–"],
            ].map(([k, val]) => (
              <div key={k}><dt className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{k}</dt><dd className="font-bold tabular-nums">{val}</dd></div>
            ))}
          </dl>
        </div>
        {budgetBlock(g, v)}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button className="max-lg:hidden" onClick={() => { setEditing(null); setAdding(true); }}><Plus /> Add expense</Button>
          <Button variant="outline" className="bg-surface/60 max-lg:flex-1" onClick={() => goAside("settle")} disabled={!v.plan.length && !g.expenses.length}><HandCoins /> Settle up{v.plan.length > 0 && <span className="ml-1 rounded-full bg-primary/15 px-1.5 text-[11px] text-primary">{v.plan.length}</span>}</Button>
          <Button variant="outline" className="bg-surface/60 max-lg:flex-1" onClick={() => setInvite(true)}><UserPlus /> Invite</Button>
        </div>
      </section>
    );
  };

  const feed = (g: GroupData, v: NonNullable<typeof view>) => {
    const present = CATEGORIES.filter((c) => g.expenses.some((e) => e.category === c));
    return (
      <section aria-label="Expenses" className={cn("min-w-0", !onExpenses && "max-lg:hidden")}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-bold">Expenses <span className="text-sm font-medium text-muted-foreground">{g.expenses.length}</span></h2>
          {g.expenses.length > 3 && (
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search expenses" aria-label="Search expenses" className="h-9 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm outline-none focus:border-primary" />
            </div>
          )}
        </div>
        {present.length > 1 && (
          <div className="tw-noscroll -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Filter by category">
            {(["all", ...present] as const).map((c) => {
              const on = cat === c;
              const Icon = c === "all" ? null : CAT[c].icon;
              return (
                <button key={c} type="button" role="radio" aria-checked={on} onClick={() => setCat(c)} className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-line text-muted-foreground hover:border-primary hover:text-foreground")}>
                  {Icon && <Icon className="size-3.5" />}{c === "all" ? "All" : CATEGORY_LABEL[c]}
                </button>
              );
            })}
          </div>
        )}

        {!g.expenses.length ? (
          <div className={cn(panel, "grid place-items-center gap-3 px-6 py-14 text-center")}>
            <span className="grid size-16 place-items-center rounded-2xl bg-primary/15 text-primary"><Receipt className="size-8" /></span>
            <b className="text-lg">No expenses yet</b>
            <p className="max-w-xs text-sm text-muted-foreground">Add the first thing someone paid for. The balances and who owes whom appear on their own.</p>
            <Button onClick={() => { setEditing(null); setAdding(true); }}><Plus /> Add the first expense</Button>
          </div>
        ) : !shown.length ? (
          <p className={cn(panel, "p-6 text-center text-sm text-muted-foreground")}>Nothing matches. <button type="button" className="font-medium text-primary hover:underline" onClick={() => { setQ(""); setCat("all"); }}>Clear filters</button></p>
        ) : (
          <div className="space-y-5">
            {groups.map((grp) => (
              <div key={grp.date}>
                <div className="mb-1.5 flex items-baseline justify-between px-1 text-xs font-semibold text-muted-foreground"><span>{dayLabel(grp.date)}</span><span className="tabular-nums">{inr(grp.total)}</span></div>
                <ul className="space-y-2">
                  {grp.items.map((e) => {
                    const c = CAT[e.category];
                    const myPaid = g.me ? e.paidBy.filter((p) => p.member === g.me).reduce((a, p) => a + p.amount, 0) : 0;
                    const myOwed = g.me ? (owedBy(e)[g.me] ?? 0) : 0;
                    const delta = myPaid - myOwed;
                    const who = e.paidBy.length === 1 ? v.name(e.paidBy[0].member) : `${e.paidBy.length} people`;
                    return (
                      <li key={e.id} className="group flex items-stretch rounded-2xl border border-line bg-surface transition-colors hover:border-primary/50">
                        <button type="button" aria-label={`Edit ${e.title}`} onClick={() => { setEditing(e); setAdding(true); }} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary sm:p-3.5">
                          <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", c.tile)}><c.icon className="size-5" /><span className="sr-only">{CATEGORY_LABEL[e.category]}</span></span>
                          <span className="min-w-0 flex-1">
                            <b className="block truncate text-[15px]">{e.title}</b>
                            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                              {e.paidBy.length === 1 && <Avatar name={who} i={v.ix(e.paidBy[0].member)} className="size-4 text-[9px]" />}
                              <span className="min-w-0 truncate"><b className="font-medium text-foreground">{who}</b> paid · {e.split.length === g.members.length ? "everyone" : `${e.split.length} of ${g.members.length}`}, {MODE_WORD[e.mode]}</span>
                            </span>
                            {e.note && <span className="mt-0.5 block truncate text-xs text-muted-foreground italic">{e.note}</span>}
                          </span>
                          <span className="shrink-0 text-right">
                            <b className="block text-[15px] tabular-nums">{inr(e.amount)}</b>
                            {g.me && (myPaid === 0 && myOwed === 0
                              ? <span className="text-[11px] text-muted-foreground">not involved</span>
                              : delta === 0 ? <span className="text-[11px] text-muted-foreground">square</span>
                              : <span className={cn("inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums", delta > 0 ? "text-good" : "text-bad")}>{delta > 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownLeft className="size-3" />}{delta > 0 ? "you lent" : "you owe"} {inr(Math.abs(delta))}</span>)}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={confirm === e.id ? `Confirm delete ${e.title}` : `Delete ${e.title}`}
                          onBlur={() => setConfirm(null)}
                          onClick={() => (confirm === e.id ? (setConfirm(null), qc.setQueryData<GroupData>(key, (old) => (old ? { ...old, expenses: old.expenses.filter((x) => x.id !== e.id) } : old)), run({ op: "deleteExpense", id: e.id }, "Expense deleted")) : setConfirm(e.id))}
                          className={cn("grid w-10 shrink-0 place-items-center rounded-r-2xl border-l border-line text-muted-foreground transition-colors hover:text-bad", confirm === e.id ? "bg-bad/10 text-bad" : "md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100")}
                        >{confirm === e.id ? <Check className="size-4" /> : <Trash2 className="size-4" />}</button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}

        {payments.length > 0 && (
          <section aria-label="Payments made" className="mt-8">
            <h3 className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Payments made · {payments.length}</h3>
            <ul className="space-y-2">
              {payments.map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-good/15 text-good"><HandCoins className="size-5" /></span>
                  <span className="min-w-0 flex-1 text-sm"><b>{v.name(s.from)}</b> paid <b>{v.name(s.to)}</b><span className="block text-xs text-muted-foreground">{dayLabel(s.date)}{s.by && ` · marked by ${s.by}`}</span></span>
                  <b className="shrink-0 text-sm tabular-nums">{inr(s.amount)}</b>
                  <Button variant="ghost" size="icon-sm" aria-label="Undo this payment" onClick={() => run({ op: "deleteSettlement", id: s.id }, "Payment removed")}><X /></Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>
    );
  };

  const settleTab = (g: GroupData, v: NonNullable<typeof view>) => (
    <div className="space-y-3">
      {!g.expenses.length ? (
        <p className="rounded-2xl bg-surface-2/60 p-5 text-center text-sm text-muted-foreground">Add expenses to see who should pay whom.</p>
      ) : !v.plan.length ? (
        <div className="grid place-items-center gap-2 rounded-2xl bg-good/10 px-5 py-10 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-good/15 text-good"><PartyPopper className="size-7" /></span>
          <b className="text-lg">Everyone is settled up</b>
          <p className="text-sm text-muted-foreground">No one owes anyone anything.</p>
        </div>
      ) : (
        <>
          <p className="px-1 text-xs text-muted-foreground">The fewest payments that clear everything:</p>
          <ul className="space-y-2.5">
            {v.plan.map((t) => {
              const mineFrom = t.from === g.me, mineTo = t.to === g.me;
              return (
                <li key={t.from + t.to} className={cn("rounded-2xl border p-3.5", mineFrom ? "border-bad/40 bg-bad/5" : mineTo ? "border-good/40 bg-good/5" : "border-line")}>
                  {(mineFrom || mineTo) && <span className={cn("mb-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase", mineFrom ? "bg-bad/15 text-bad" : "bg-good/15 text-good")}>{mineFrom ? "You pay" : "Pays you"}</span>}
                  <div className="flex items-center gap-2">
                    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center"><Avatar name={v.name(t.from)} i={v.ix(t.from)} className="size-11 text-base" /><span className="max-w-full truncate text-sm font-medium">{v.name(t.from)}</span></div>
                    <div className="flex shrink-0 flex-col items-center"><b className="text-lg tabular-nums">{inr(t.amount)}</b><span className="flex items-center text-muted-foreground"><i className="h-px w-8 bg-line" /><ArrowRight className="size-4" aria-label="pays" /></span></div>
                    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center"><Avatar name={v.name(t.to)} i={v.ix(t.to)} className="size-11 text-base" /><span className="max-w-full truncate text-sm font-medium">{v.name(t.to)}</span></div>
                  </div>
                  <Button size="sm" variant="outline" className="mt-3 w-full" disabled={op.isPending} onClick={() => run({ op: "addSettlement", from: t.from, to: t.to, amount: t.amount, date: todayIso() }, "Marked as paid")}><Check /> Mark as paid</Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {g.expenses.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button variant="outline" className="flex-1" onClick={async () => { if (await copyText(settleText(g.title, g))) flashText(); else toast("Couldn't copy"); }}>{textCopied ? <Check /> : <Copy />} {textCopied ? "Copied" : "Copy summary"}</Button>
          <Button variant="outline" className="flex-1 text-whatsapp hover:text-whatsapp" onClick={() => window.open(waUrl(settleText(g.title, g)), "_blank", "noopener")}><WhatsAppIcon /> Send on WhatsApp</Button>
        </div>
      )}
    </div>
  );

  const balancesTab = (g: GroupData, v: NonNullable<typeof view>) => {
    const max = Math.max(1, ...v.bal.map((b) => Math.abs(b.net)));
    return (
      <ul className="space-y-2">
        {[...v.bal].sort((a, b) => b.net - a.net).map((b) => (
          <li key={b.id} className="rounded-2xl border border-line p-3.5">
            <div className="flex items-center gap-3">
              <Avatar name={v.name(b.id)} i={v.ix(b.id)} className="size-10 text-sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{v.name(b.id)}{b.id === g.me && <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">You</span>}</span>
                <span className="block text-[11px] text-muted-foreground tabular-nums">paid {inr(b.paid)} · share {inr(b.owed)}</span>
              </span>
              <span className="text-right"><b className={cn("block text-base tabular-nums", b.net > 0 ? "text-good" : b.net < 0 ? "text-bad" : "text-muted-foreground")}>{b.net > 0 ? "+" : ""}{inr(b.net)}</b><span className="text-[10px] text-muted-foreground">{b.net > 0 ? "gets back" : b.net < 0 ? "owes" : "square"}</span></span>
            </div>
            <div aria-hidden className="relative mt-3 h-2 rounded-full bg-surface-2">
              <i className="absolute inset-y-0 left-1/2 w-px bg-line" />
              <i className={cn("absolute inset-y-0 rounded-full", b.net >= 0 ? "left-1/2 bg-good" : "right-1/2 bg-bad")} style={{ width: `${(Math.abs(b.net) / max) * 50}%` }} />
            </div>
          </li>
        ))}
      </ul>
    );
  };

  const spendTab = (g: GroupData, v: NonNullable<typeof view>) => {
    if (!v.sum.total) return <p className="rounded-2xl bg-surface-2/60 p-5 text-center text-sm text-muted-foreground">Spending shows up here once there are expenses.</p>;
    const most = Math.max(1, ...v.sum.perPerson.map((p) => Math.max(p.paid, p.spent)));
    return (
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <div className="relative">
            <Donut parts={v.sum.byCategory} />
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div><span className="block text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">Total</span><b className="text-lg tabular-nums">{inr(v.sum.total)}</b></div></div>
          </div>
          <ul className="w-full min-w-0 flex-1 space-y-1.5">
            {v.sum.byCategory.map((c) => (
              <li key={c.category} className="flex items-center gap-2 text-sm">
                <i className={cn("size-2.5 shrink-0 rounded-full", CAT[c.category].dot)} />
                <span className="min-w-0 flex-1 truncate">{CATEGORY_LABEL[c.category]}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{Math.round((c.amount / v.sum.total) * 100)}%</span>
                <b className="w-20 text-right text-xs tabular-nums">{inr(c.amount)}</b>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Paid vs own share</h3>
          <ul className="space-y-3">
            {v.sum.perPerson.map((p) => (
              <li key={p.id}>
                <div className="flex items-center justify-between text-sm"><span className="flex min-w-0 items-center gap-2"><Avatar name={v.name(p.id)} i={v.ix(p.id)} className="size-6 text-[10px]" /><span className="truncate">{v.name(p.id)}</span></span><span className="text-xs text-muted-foreground tabular-nums">{inr(p.paid)} paid · {inr(p.spent)} share</span></div>
                <div className="mt-1.5 space-y-1" aria-hidden>
                  <div className="h-1.5 rounded-full bg-surface-2"><i className="block h-full rounded-full bg-primary" style={{ width: `${(p.paid / most) * 100}%` }} /></div>
                  <div className="h-1.5 rounded-full bg-surface-2"><i className="block h-full rounded-full bg-muted-foreground/60" style={{ width: `${(p.spent / most) * 100}%` }} /></div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex items-center gap-3 text-[11px] text-muted-foreground"><span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-primary" /> Paid</span><span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-muted-foreground/60" /> Own share</span></p>
        </div>
      </div>
    );
  };

  const peopleTab = (g: GroupData) => (
    <div className="space-y-4">
      <div className="rounded-2xl bg-primary/10 p-4">
        <b className="flex items-center gap-2 text-sm"><UserPlus className="size-4 text-primary" /> Invite friends</b>
        <p className="mt-1 text-xs text-muted-foreground">Anyone with the link signs in and joins with one tap. They then appear below on their own.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" className="bg-whatsapp text-[#04321a] hover:bg-whatsapp/85" onClick={whatsapp}><WhatsAppIcon /> WhatsApp</Button>
          <Button size="sm" variant="outline" className="bg-surface/60" onClick={share}>{linkCopied ? <Check /> : <Link2 />} {linkCopied ? "Copied" : "Copy link"}</Button>
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">On this sheet · {g.members.length}/{MAX_MEMBERS}</h3>
        <ul className="space-y-1.5">
          {g.members.map((m, i) => {
            const used = g.expenses.some((e) => e.paidBy.some((p) => p.member === m.id) || e.split.some((s) => s.member === m.id)) || g.settlements.some((s) => s.from === m.id || s.to === m.id);
            return (
              <li key={m.id} className="flex items-center gap-3 rounded-xl border border-line p-2.5">
                <Avatar name={m.name} i={i} className="size-9 text-sm" />
                {renaming?.id === m.id ? (
                  <form className="flex min-w-0 flex-1 gap-1.5" onSubmit={(e) => { e.preventDefault(); if (renaming.name.trim()) run({ op: "renameMember", id: m.id, name: renaming.name }, undefined, () => setRenaming(null)); }}>
                    <input aria-label={`New name for ${m.name}`} autoFocus value={renaming.name} maxLength={24} onChange={(e) => setRenaming({ id: m.id, name: e.target.value })} className={field} />
                    <Button type="submit" size="icon-sm" aria-label="Save name"><Check /></Button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{m.name}{m.id === g.me && <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">You</span>}{m.id === g.ownerMember && <span className="ml-1.5 rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">Owner</span>}</span>
                      <span className={cn("mt-0.5 inline-flex items-center gap-1 text-[11px]", m.joined ? "text-good" : "text-muted-foreground")}>{m.joined ? <><Check className="size-3" /> Joined</> : "Added by name · not on the app"}</span>
                    </span>
                    <Button variant="ghost" size="icon-sm" aria-label={`Rename ${m.name}`} onClick={() => setRenaming({ id: m.id, name: m.name })}><Pencil /></Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Remove ${m.name}`} disabled={used} title={used ? "Part of an expense or payment" : "Remove"} onClick={() => run({ op: "removeMember", id: m.id })}><X /></Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {g.members.length < MAX_MEMBERS && (manual ? (
          <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (newName.trim()) run({ op: "addMember", name: newName }, undefined, () => { setNewName(""); setManual(false); }); }}>
            <div className="flex gap-2">
              <input aria-label="Name of the person" autoFocus value={newName} maxLength={24} placeholder="Their name" onChange={(e) => setNewName(e.target.value)} className={field} />
              <Button type="submit" variant="outline" size="icon" aria-label="Add person" disabled={op.isPending}><Plus /></Button>
              <Button type="button" variant="ghost" size="icon" aria-label="Cancel" onClick={() => { setManual(false); setNewName(""); }}><X /></Button>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">For someone who won&apos;t join, like a child or a friend who settles in cash. You add their expenses for them.</p>
          </form>
        ) : (
          <button type="button" onClick={() => setManual(true)} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><Plus className="size-3.5" /> Add someone who won&apos;t join</button>
        ))}
      </div>
      {g.owner && (
        <Button
          variant="outline"
          className={cn("w-full", confirmDelete ? "border-bad/60 text-bad hover:bg-bad/10 hover:text-bad" : "text-muted-foreground")}
          disabled={del.isPending}
          onBlur={() => setConfirmDelete(false)}
          onClick={() => (confirmDelete ? del.mutate() : setConfirmDelete(true))}
        >{del.isPending ? <Loader2 className="tw-spin" /> : <Trash2 />} {confirmDelete ? "Tap again to delete for everyone" : "Delete this sheet"}</Button>
      )}
    </div>
  );

  const ASIDE_OPTS: { value: Aside; label: string; badge?: number }[] = [
    { value: "settle", label: "Settle up", badge: view?.plan.length },
    { value: "balances", label: "Balances" },
    { value: "spend", label: "Spending" },
    { value: "people", label: "People" },
  ];

  return (
    <>
      {!embedded && <Header />}
      {!embedded && <SavedHost />}
      <main className={embedded ? "w-full px-4 py-4" : "mx-auto w-full max-w-[1180px] px-4 pt-[88px] pb-28 sm:px-6 lg:px-8 lg:pb-16"}>
        {!embedded && <div className="mb-3 flex items-center justify-between gap-2">
          <Link href="/split" className="rounded text-xs font-medium text-muted-foreground outline-none hover:text-primary focus-visible:text-primary">&larr; All sheets</Link>
        </div>}
        {query.isPending ? (
          <Skel />
        ) : query.isError || !g || !view ? (
          <div className="grid place-items-center gap-2 py-24 text-center">
            <CircleAlert className="size-8 text-bad" />
            <b className="text-lg">Can&apos;t open this sheet</b>
            <p className="text-sm text-muted-foreground">{splitMessage(query.error)}</p>
            <Button asChild className="mt-2"><Link href="/split">My sheets</Link></Button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* title and who is in */}
            <div>
              {title === null ? (
                <div className="flex items-start gap-2">
                  <h1 className="min-w-0 text-[clamp(1.8rem,5.5vw,2.6rem)] leading-[1.1] font-bold tracking-tight break-words">{g.title}</h1>
                  {g.owner && <Button variant="ghost" size="icon-sm" aria-label="Rename sheet" onClick={() => setTitle(g.title)}><Pencil /></Button>}
                </div>
              ) : (
                <form
                  className="max-w-2xl"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const t = title.trim();
                    if (t && t !== g.title) {
                      // show the new name straight away; if the save fails the sheet is read again and the old name returns
                      qc.setQueryData<GroupData>(key, (old) => (old ? { ...old, title: t } : old));
                      run({ op: "renameGroup", title: t }, "Renamed");
                    }
                    setTitle(null);
                  }}
                >
                  {/* it looks like the heading itself being typed over, with a line under it */}
                  <div className="flex items-center gap-2 border-b-2 border-primary pb-1">
                    <input
                      aria-label="Sheet title"
                      autoFocus
                      onFocus={(e) => e.currentTarget.select()}
                      value={title}
                      maxLength={60}
                      placeholder="Name this sheet"
                      onChange={(e) => setTitle(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Escape") setTitle(null); }}
                      className="min-w-0 flex-1 bg-transparent text-[clamp(1.8rem,5.5vw,2.6rem)] leading-[1.1] font-bold tracking-tight outline-none placeholder:text-muted-foreground/50"
                    />
                    <button type="submit" disabled={!title.trim()} aria-label="Save title" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-transform hover:bg-primary-2 active:scale-95 disabled:opacity-40"><Check className="size-5" /></button>
                    <button type="button" aria-label="Cancel" onClick={() => setTitle(null)} className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"><X className="size-5" /></button>
                  </div>
                  <p className="mt-1.5 flex justify-between text-xs text-muted-foreground"><span>Enter to save · Esc to cancel</span><span className="tabular-nums">{title.length}/60</span></p>
                </form>
              )}
              <button type="button" onClick={() => goAside("people")} className="mt-2 flex max-w-full items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={`People on this sheet: ${g.members.map((m) => m.name).join(", ")}. Open people`}>
                <span className="flex -space-x-2">{g.members.slice(0, 6).map((m, i) => <Avatar key={m.id} name={m.name} i={i} className="size-7 border-2 border-background text-[11px]" />)}</span>
                <span className="min-w-0 truncate text-sm text-muted-foreground">{g.members.slice(0, 4).map((m) => m.name).join(", ")}{g.members.length > 4 && ` +${g.members.length - 4} more`}</span>
              </button>
            </div>

            {!g.me && (() => {
              const invited = g.invitedAs ? g.members.find((m) => m.id === g.invitedAs) : null;
              const free = g.members.filter((m) => !m.joined);
              const first = (user?.name ?? "").trim().split(/\s+/)[0] || "me";
              return (
                <div className="rounded-2xl border border-primary/40 bg-primary/10 p-4 text-sm">
                  <p className="flex items-start gap-2"><UserCheck className="mt-0.5 size-4 shrink-0 text-primary" /><span><b>{invited ? `${g.ownerName ?? "A friend"} added you as ${invited.name}.` : `${g.ownerName ?? "A friend"} invited you to this sheet.`}</b> <span className="text-muted-foreground">Join to add what you paid. It then shows in your list.</span></span></p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button size="sm" disabled={op.isPending} onClick={() => run({ op: "joinSelf" }, "You're in")}><UserCheck /> Join as {invited ? invited.name : first}</Button>
                    {!invited && free.length > 0 && (
                      <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">or I&apos;m already listed as
                        <span className="w-40 max-w-full"><Dropdown label="I am already listed as" value="" placeholder="Pick a name" onChange={(v) => v && run({ op: "claimMember", id: v }, "Got it. This sheet is now in your list.")} options={free.map((m) => ({ v: m.id, label: m.name }))} /></span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {hero(g, view)}

            {/* on a phone the expenses and the side panels take turns */}
            <div className="lg:hidden">
              <Segmented fill badgeTone="primary" label="Sections" value={onExpenses ? "expenses" : aside} onChange={(v) => (v === "expenses" ? setOnExpenses(true) : goAside(v as Aside))}
                options={[{ value: "expenses", label: "Expenses" }, ...ASIDE_OPTS]} className="w-full" />
            </div>

            <div className="grid items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_390px]">
              {feed(g, view)}
              <aside aria-label="Balances and people" className={cn("min-w-0 lg:sticky lg:top-[88px]", onExpenses && "max-lg:hidden")}>
                <div className={cn(panel, "p-4 sm:p-5")}>
                  <div className="mb-4 max-lg:hidden"><Segmented fill badgeTone="primary" label="Panel" value={aside} onChange={(v) => setAside(v as Aside)} options={ASIDE_OPTS} className="w-full" /></div>
                  {aside === "settle" && settleTab(g, view)}
                  {aside === "balances" && balancesTab(g, view)}
                  {aside === "spend" && spendTab(g, view)}
                  {aside === "people" && peopleTab(g)}
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>

      {g && (
        <>
          <button type="button" onClick={() => { setEditing(null); setAdding(true); }} aria-label="Add expense" className="fixed right-4 bottom-5 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-transform active:scale-95 lg:hidden"><Plus className="size-5" /> Add expense</button>
          <SplitExpenseDialog
            open={adding}
            onOpenChange={setAdding}
            members={g.members}
            me={g.me}
            expense={editing}
            saving={op.isPending}
            onSave={(expense) => run(editing ? { op: "updateExpense", id: editing.id, expense } : { op: "addExpense", expense }, editing ? "Expense updated" : "Expense added", () => setAdding(false))}
          />
          <Dialog open={invite} onOpenChange={setInvite}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Invite friends to {g.title}</DialogTitle>
                <DialogDescription>Send them the link. They sign in, tap Join, and can add what they paid.</DialogDescription>
              </DialogHeader>
              <div className="flex gap-2"><input readOnly value={url} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} className={cn(field, "text-xs")} /><Button variant="outline" onClick={share}>{linkCopied ? <Check /> : <Link2 />} {linkCopied ? "Copied" : "Copy"}</Button></div>
              <Button className="w-full bg-whatsapp text-[#04321a] hover:bg-whatsapp/85" onClick={whatsapp}><WhatsAppIcon /> Invite on WhatsApp</Button>
            </DialogContent>
          </Dialog>
        </>
      )}
    </>
  );
}
