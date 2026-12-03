"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dropdown } from "./kit";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CATEGORIES, MAX_PAISE, expenseInput, guessCategory, inr, owedBy, parseDecimal, type Category, type Expense, type ExpenseInput, type SplitMode } from "@/lib/split";
import { todayIso } from "@/lib/split-client";
import { cn } from "@/lib/utils";

export const CATEGORY_LABEL: Record<Category, string> = { food: "Food", stay: "Stay", transport: "Transport", activities: "Activities", shopping: "Shopping", other: "Other" };
const MODE_LABEL: Record<SplitMode, [string, string]> = {
  equal: ["Equally", "Same share for each person"],
  exact: ["Amounts", "Type what each person owes"],
  percent: ["Percent", "Each person's percentage"],
  shares: ["Shares", "Like 2 : 1 : 1"],
};

const field = "w-full rounded-lg border border-transparent bg-surface-2 px-3 py-2.5 text-sm outline-none transition-colors duration-200 focus:border-primary focus-visible:border-primary";
const label = "mb-1 block text-xs font-semibold tracking-wide text-muted-foreground uppercase";

/** Keeps only what a rupee amount can hold: digits and one dot, with at most two decimals ("1,2a3.456" -> "123.45"). */
const money = (v: string) => {
  const t = v.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const [whole, ...rest] = t.split(".");
  return rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole;
};
const digits = (v: string) => v.replace(/\D/g, "");

/** 12345 -> "123.45" for putting an amount back into a text box. */
const plain = (p: number) => `${Math.floor(p / 100)}.${String(p % 100).padStart(2, "0")}`;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: { id: string; name: string }[];
  /** the member that is the viewer, used as the default payer */
  me: string | null;
  /** set when editing */
  expense?: Expense | null;
  saving: boolean;
  onSave: (e: ExpenseInput) => void;
}

/** Add or edit an expense: what, how much, who paid (one or several) and how it is divided. */
export function SplitExpenseDialog({ open, onOpenChange, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={(o) => !rest.saving && onOpenChange(o)}>
      <DialogContent className="flex max-h-[min(92vh,900px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(600px,94vw)]">
        <ExpenseForm {...rest} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

// The form only exists while the dialog is open, so its fields start fresh (or from the expense being edited) every time.
function ExpenseForm({ members, me, expense, saving, onSave, close }: Omit<Props, "open" | "onOpenChange"> & { close: () => void }) {
  const e = expense;
  const [title, setTitle] = useState(e?.title ?? "");
  const [amount, setAmount] = useState(e ? plain(e.amount) : "");
  const [date, setDate] = useState(e?.date ?? todayIso());
  const [category, setCategory] = useState<Category>(e?.category ?? "other");
  // the category follows what is typed, until the person picks one themselves (an expense being edited keeps its own)
  const [picked, setPicked] = useState(!!e);
  const [auto, setAuto] = useState(false);
  const [note, setNote] = useState(e?.note ?? "");
  const [multi, setMulti] = useState((e?.paidBy.length ?? 1) > 1);
  const [payer, setPayer] = useState(e?.paidBy[0]?.member ?? me ?? members[0]?.id ?? "");
  const [paid, setPaid] = useState<Record<string, string>>(Object.fromEntries((e?.paidBy ?? []).map((p) => [p.member, plain(p.amount)])));
  const [mode, setMode] = useState<SplitMode>(e?.mode ?? "equal");
  const [on, setOn] = useState<Set<string>>(new Set(e ? e.split.map((s) => s.member) : members.map((m) => m.id)));
  // "everyone" follows the sheet's people; "selected" lets you leave some out (only some people shared it)
  const [everyone, setEveryone] = useState(!e || e.split.length === members.length);
  const [vals, setVals] = useState<Record<string, string>>(
    Object.fromEntries((e?.split ?? []).map((s) => [s.member, e?.mode === "shares" ? String(s.value) : e?.mode === "equal" ? "" : plain(s.value)])),
  );
  const [tried, setTried] = useState(false); // set after a failed save, so the message shows and then follows the form

  const total = parseDecimal(amount);
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? "?";

  /** The expense as the server will see it, or the first thing wrong with it. */
  const built = useMemo(() => {
    if (total === null || total < 1) return { error: "Enter the amount" };
    if (total > MAX_PAISE) return { error: "That amount is too large" };
    const paidBy = multi
      ? members.filter((m) => paid[m.id]?.trim()).map((m) => ({ member: m.id, amount: parseDecimal(paid[m.id]) ?? 0 }))
      : [{ member: payer, amount: total }];
    const split = members
      .filter((m) => on.has(m.id))
      .map((m) => {
        const raw = vals[m.id]?.trim() ?? "";
        const n = parseDecimal(raw);
        return { member: m.id, value: mode === "equal" ? 1 : mode === "shares" ? (/^\d+$/.test(raw) ? Number(raw) : 0) : (n ?? 0) };
      });
    const r = expenseInput.safeParse({ title, amount: total, date, category, note, paidBy, mode, split });
    return r.success ? { input: r.data } : { error: r.error.issues[0]?.message ?? "Check the details" };
  }, [total, multi, paid, payer, on, vals, mode, title, date, category, note, members]);

  // live feedback while typing the split, so nobody has to guess what is left
  const typed = members.filter((m) => on.has(m.id)).reduce((a, m) => a + (mode === "shares" ? (/^\d+$/.test(vals[m.id] ?? "") ? Number(vals[m.id]) : 0) : (parseDecimal(vals[m.id] ?? "") ?? 0)), 0);
  const paidTyped = members.reduce((a, m) => a + (parseDecimal(paid[m.id] ?? "") ?? 0), 0);
  const preview = built.input ? owedBy(built.input) : null;
  const hint =
    mode === "exact" && total ? (typed === total ? "Adds up to the total" : `${inr(Math.abs(total - typed))} ${typed < total ? "left to assign" : "too much"}`) :
    mode === "percent" ? (typed === 10000 ? "Adds up to 100%" : `${(Math.abs(10000 - typed) / 100).toFixed(2).replace(/\.?0+$/, "")}% ${typed < 10000 ? "left to assign" : "too much"}`) : "";

  const radio = (on_: boolean) => cn("rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors duration-200", on_ ? "border-primary bg-primary text-primary-foreground" : "border-line bg-surface-2 hover:border-primary/60");
  const pickScope = (all: boolean) => { setEveryone(all); if (all) setOn(new Set(members.map((m) => m.id))); };
  const toggle = (id: string) => setOn((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (built.input) onSave(built.input);
        else setTried(true);
      }}
    >
      <DialogHeader className="px-[18px] pt-[18px] pb-3 text-left">
        <DialogTitle className="text-xl font-bold">{e ? "Edit expense" : "Add an expense"}</DialogTitle>
        <DialogDescription className="text-[13px]">Amounts are in rupees. Shares always add up to the exact total.</DialogDescription>
      </DialogHeader>
      <div className="grid min-h-0 flex-1 gap-4 overflow-auto px-[18px] pt-1 pb-4 max-[600px]:px-3">
        <label className="block">
          <span className={label}>What was it for?</span>
          <input value={title} maxLength={60} placeholder="Dinner at the beach shack" onChange={(ev) => {
              const v = ev.target.value;
              setTitle(v);
              if (!picked) { const g = guessCategory(v); setCategory(g ?? "other"); setAuto(!!g); }
            }} className={field} />
        </label>
        <div className="grid gap-3 min-[480px]:grid-cols-2">
          <label className="block">
            <span className={label}>Amount (₹)</span>
            <input value={amount} inputMode="decimal" placeholder="0.00" autoFocus onChange={(ev) => setAmount(money(ev.target.value))} className={cn(field, "text-base font-semibold tabular-nums")} />
          </label>
          <label className="block">
            <span className={label}>Date</span>
            <input type="date" value={date} onChange={(ev) => setDate(ev.target.value)} className={field} />
          </label>
        </div>
        <div>
          <span className={cn(label, "mb-2 flex h-6 items-center gap-2")}>Category{auto && !picked && <span className="inline-flex h-5 items-center gap-1 rounded-full bg-primary/15 px-2 text-[10px] leading-none font-semibold tracking-normal text-primary normal-case"><Sparkles className="size-3" /> Picked from your text</span>}</span>
          <div role="radiogroup" aria-label="Category" className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => <button key={c} type="button" role="radio" aria-checked={category === c} onClick={() => { setCategory(c); setPicked(true); setAuto(false); }} className={radio(category === c)}>{CATEGORY_LABEL[c]}</button>)}
          </div>
        </div>

        <fieldset className="min-w-0">
          <legend className={label}>Paid by</legend>
          <div role="radiogroup" aria-label="One payer or several" className="mb-2 flex gap-1.5">
            <button type="button" role="radio" aria-checked={!multi} onClick={() => setMulti(false)} className={radio(!multi)}>One person</button>
            <button type="button" role="radio" aria-checked={multi} onClick={() => setMulti(true)} className={radio(multi)}>Several people</button>
          </div>
          {multi ? (
            <div className="space-y-1.5">
              {members.map((m) => (
                <label key={m.id} className="flex items-center gap-2 rounded-lg bg-surface-2/60 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-sm">{m.name}</span>
                  <input aria-label={`Amount paid by ${m.name}`} value={paid[m.id] ?? ""} inputMode="decimal" placeholder="0.00" onChange={(ev) => setPaid({ ...paid, [m.id]: money(ev.target.value) })} className="w-28 rounded-md border border-transparent bg-surface px-2 py-1.5 text-right text-sm tabular-nums outline-none focus:border-primary" />
                </label>
              ))}
              {total ? <p className="text-xs text-muted-foreground">{paidTyped === total ? "Adds up to the total" : `${inr(Math.abs(total - paidTyped))} ${paidTyped < total ? "left to assign" : "too much"}`}</p> : null}
            </div>
          ) : (
            <Dropdown label="Who paid" value={payer} onChange={setPayer} options={members.map((m) => ({ v: m.id, label: m.name }))} triggerClassName="h-11 border-transparent bg-surface-2" />
          )}
        </fieldset>

        <fieldset className="min-w-0">
          <legend className={label}>Split</legend>
          <div role="radiogroup" aria-label="Who shares this expense" className="mb-2 inline-flex rounded-lg bg-surface-2 p-0.5 text-xs font-medium">
            <button type="button" role="radio" aria-checked={everyone} onClick={() => pickScope(true)} className={cn("rounded-md px-3 py-1.5 transition-colors", everyone ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>Everyone ({members.length})</button>
            <button type="button" role="radio" aria-checked={!everyone} onClick={() => pickScope(false)} className={cn("rounded-md px-3 py-1.5 transition-colors", !everyone ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>Selected people</button>
          </div>
          <div role="radiogroup" aria-label="How to split" className="mb-1 flex flex-wrap gap-1.5">
            {(Object.keys(MODE_LABEL) as SplitMode[]).map((m) => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={radio(mode === m)}>{MODE_LABEL[m][0]}</button>)}
          </div>
          <p className="mb-2 text-xs text-muted-foreground">{MODE_LABEL[mode][1]}{hint && <> · <b className={cn("font-semibold", /left|too much/.test(hint) ? "text-bad" : "text-good")}>{hint}</b></>}</p>
          {everyone && mode === "equal" ? (
            <p className="rounded-lg bg-surface-2/60 px-3 py-2 text-sm text-muted-foreground">
              Shared equally by {members.map((m) => m.name).join(", ")}{preview && total ? <> · <b className="text-foreground tabular-nums">{inr(Math.floor(total / members.length))}</b> each</> : null}
            </p>
          ) : (
          <div className="space-y-1.5">
            {members.map((m) => {
              const checked = on.has(m.id);
              return (
                <div key={m.id} className="flex items-center gap-2 rounded-lg bg-surface-2/60 px-3 py-1.5">
                  <label className="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
                    <input type="checkbox" checked={checked} disabled={everyone} onChange={() => toggle(m.id)} className="size-4 shrink-0 accent-primary" />
                    <span className="truncate">{m.name}</span>
                  </label>
                  {checked && mode !== "equal" && (
                    <input
                      aria-label={`${mode === "exact" ? "Amount" : mode === "percent" ? "Percent" : "Shares"} for ${m.name}`}
                      value={vals[m.id] ?? ""}
                      inputMode={mode === "shares" ? "numeric" : "decimal"}
                      placeholder={mode === "shares" ? "1" : mode === "percent" ? "%" : "0.00"}
                      onChange={(ev) => setVals({ ...vals, [m.id]: mode === "shares" ? digits(ev.target.value) : money(ev.target.value) })}
                      className="w-20 rounded-md border border-transparent bg-surface px-2 py-1.5 text-right text-sm tabular-nums outline-none focus:border-primary"
                    />
                  )}
                  <span className="w-20 shrink-0 text-right text-xs text-muted-foreground tabular-nums" aria-hidden={!checked}>{checked && preview?.[m.id] !== undefined ? inr(preview[m.id]) : ""}</span>
                </div>
              );
            })}
          </div>
          )}
        </fieldset>

        <label className="block">
          <span className={label}>Note (optional)</span>
          <input value={note} maxLength={200} onChange={(ev) => setNote(ev.target.value)} className={field} />
        </label>
      </div>
      {/* the message sits with the buttons, which are always on screen, not at the end of a long scrolling form */}
      {tried && built.error && <p role="alert" className="mx-3.5 mb-2 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm font-medium text-bad">{built.error}</p>}
      <DialogFooter className="flex-row flex-wrap gap-2 border-t border-line px-3.5 pt-3 pb-3.5 sm:justify-start">
        <Button type="submit" disabled={saving}>{saving && <Loader2 className="tw-spin" />} {e ? "Save changes" : "Add expense"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={close}>Cancel</Button>
      </DialogFooter>
    </form>
  );
}
