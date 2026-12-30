"use client";

import { useMemo, useState, useTransition } from "react";
import { AlertTriangle, Check, ChevronRight, Circle, Hourglass, Search } from "lucide-react";
import { MethodPicker, Sheet } from "@/components/sheet";
import { Card, ErrorNote, btn, field, labelCls } from "@/components/ui";
import { METHOD_LABEL, money, shortDate } from "@/lib/format";
import type { FeeState } from "@/lib/fees";
import { adjustFee, clearFee, recordFee, reviewFee, setSeasonStatus } from "../actions";

export type FeeListEntry = {
  id: string; name: string; patrol: string | null; active: boolean; state: FeeState; owed: number; custom: number | null;
  waived: boolean; waiveNote: string | null; method: string | null; note: string | null; enteredBy: string | null; reportedAt: string | null;
};

type Filter = "unpaid" | "reported" | "paid" | "all";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "unpaid", label: "Not paid" },
  { id: "reported", label: "To check" },
  { id: "paid", label: "Paid" },
  { id: "all", label: "All" },
];
const inFilter = (f: Filter, s: FeeState) =>
  f === "all" || (f === "unpaid" ? s === "due" || s === "overdue" || s === "not_received" : f === "reported" ? s === "reported" : s === "paid");

export function FeeBadge({ state, method }: { state: FeeState; method?: string | null }) {
  const m = method ? ` · ${METHOD_LABEL[method] ?? method}` : "";
  const base = "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[14px] font-semibold";
  if (state === "paid") return <span className={`${base} border-ok-border bg-ok-bg text-ok`}><Check size={15} strokeWidth={2.6} aria-hidden /> Paid{m}</span>;
  if (state === "reported") return <span className={`${base} border-pending-border bg-pending-bg text-pending`}><Hourglass size={15} aria-hidden /> To check{m}</span>;
  if (state === "not_received") return <span className={`${base} border-sa-red/30 bg-surface text-sa-red`}><AlertTriangle size={15} aria-hidden /> Not received</span>;
  if (state === "overdue") return <span className={`${base} border-sa-red/30 bg-surface text-sa-red`}><AlertTriangle size={15} aria-hidden /> Overdue</span>;
  if (state === "waived") return <span className={`${base} border-line bg-soft text-sa-gray`}>Waived</span>;
  return <span className={`${base} border-line bg-surface text-sa-gray`}><Circle size={14} aria-hidden /> Not paid</span>;
}

export function FeeList({ seasonId, dueOn, entries, seasonAmount }: { seasonId: string; dueOn: string; entries: FeeListEntry[]; seasonAmount: number }) {
  const [filter, setFilter] = useState<Filter>(entries.some((e) => e.state === "reported") ? "reported" : "unpaid");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.id, entries.filter((e) => inFilter(f.id, e.state)).length])), [entries]);
  const shown = entries.filter((e) => inFilter(filter, e.state) && (!query.trim() || e.name.toLowerCase().includes(query.trim().toLowerCase())));
  const current = entries.find((e) => e.id === picked) ?? null;

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="Show" className="grid grid-cols-4 gap-1.5 rounded-2xl bg-soft p-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`min-h-11 rounded-xl px-1 text-[14px] font-semibold sm:text-[15px] ${filter === f.id ? "bg-surface text-sa-blue shadow-sm" : "text-sa-gray"}`}
          >
            {f.label} <span className="tabular-nums">({counts[f.id]})</span>
          </button>
        ))}
      </div>
      <label className="flex h-[52px] items-center gap-2.5 rounded-[14px] border border-line bg-surface px-3.5">
        <Search size={20} className="text-sa-gray" aria-hidden />
        <span className="sr-only">Search scouts</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name" className="min-w-0 flex-1 bg-transparent text-[17px] outline-none" />
      </label>
      <Card className="overflow-hidden">
        {shown.map((e) => (
          <button key={e.id} type="button" onClick={() => setPicked(e.id)} className="flex min-h-[60px] w-full items-center gap-3 border-b border-sa-blue/10 px-4 py-3 text-left last:border-b-0">
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold">{e.name}</span>
              <span className="block text-[14px] text-sa-gray">
                {[e.patrol ? `${e.patrol} Patrol` : "", e.custom !== null && !e.waived ? `${money(e.owed)} (different amount)` : "", e.active ? "" : "left the troop"].filter(Boolean).join(" · ")}
              </span>
            </span>
            <FeeBadge state={e.state} method={e.state === "paid" || e.state === "reported" ? e.method : null} />
            <ChevronRight size={18} className="shrink-0 text-sa-pale" aria-hidden />
          </button>
        ))}
        {shown.length === 0 ? (
          <p className="m-0 px-4 py-5 text-[16px] text-sa-gray">
            {query ? "No scouts match that search." : filter === "unpaid" ? "Everyone has paid or reported paying. 🎉" : filter === "reported" ? "Nothing to check." : "No one here yet."}
          </p>
        ) : null}
      </Card>
      {current ? <FeeSheet key={current.id} seasonId={seasonId} dueOn={dueOn} entry={current} seasonAmount={seasonAmount} onClose={() => setPicked(null)} /> : null}
    </div>
  );
}

function FeeSheet({ seasonId, dueOn, entry: e, seasonAmount, onClose }: { seasonId: string; dueOn: string; entry: FeeListEntry; seasonAmount: number; onClose: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [method, setMethod] = useState<"venmo" | "zelle" | "cash" | "check" | null>(null);
  const [note, setNote] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [waived, setWaived] = useState(e.waived);
  const [waiveNote, setWaiveNote] = useState(e.waiveNote ?? "");
  const [amount, setAmount] = useState(e.custom !== null ? String(e.custom / 100) : "");
  const key = { seasonId, scoutId: e.id };
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, close = true) =>
    start(async () => {
      setError("");
      const res = await fn();
      if (!res.ok) return setError(res.error);
      if (close) onClose();
    });
  const hasPayment = e.state === "paid" || e.state === "reported" || e.state === "not_received";

  return (
    <Sheet open onClose={onClose} title={e.name}>
      <div className="flex flex-wrap items-center gap-2">
        <FeeBadge state={e.state} method={hasPayment ? e.method : null} />
        <span className="text-[15px] text-sa-gray">
          {e.state === "waived" ? "Nothing to pay" : `${money(e.owed)} · due ${shortDate(dueOn)}`}
        </span>
      </div>
      {hasPayment && e.reportedAt ? (
        <p className="m-0 text-[15px] text-sa-gray">
          {e.enteredBy === "parent" ? "Reported by a parent" : "Recorded by a leader"} {shortDate(e.reportedAt.slice(0, 10))}
          {e.note ? ` · “${e.note}”` : ""}
        </p>
      ) : null}
      {e.waived && e.waiveNote ? <p className="m-0 text-[15px] text-sa-gray">Private note: {e.waiveNote}</p> : null}

      {e.state === "reported" ? (
        <>
          <p className="m-0 text-[15px]">Check the troop {e.method ? METHOD_LABEL[e.method] : ""} account for {money(e.owed)}, then:</p>
          <div className="grid grid-cols-[3fr_2fr] gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => reviewFee(key, "confirmed"))} className={btn.ok + " h-14 text-[18px]"}>
              <Check size={20} strokeWidth={3} aria-hidden /> Confirm
            </button>
            <button type="button" disabled={pending} onClick={() => window.confirm("Mark as not received? Only do this after checking the account.") && run(() => reviewFee(key, "not_received"))} className={btn.secondary}>
              Not received
            </button>
          </div>
        </>
      ) : null}
      {e.state === "not_received" ? (
        <button type="button" disabled={pending} onClick={() => run(() => reviewFee(key, "reported"))} className={btn.quiet}>Put back to “to check”</button>
      ) : null}
      {e.state === "paid" && e.enteredBy === "parent" ? (
        <button type="button" disabled={pending} onClick={() => run(() => reviewFee(key, "reported"))} className={btn.quiet}>Undo confirm</button>
      ) : null}

      {e.state !== "paid" && e.state !== "waived" && !adjusting ? (
        <div className="flex flex-col gap-2.5 border-t border-line pt-3">
          <div className="text-[16px] font-bold">Record a payment you took</div>
          <MethodPicker value={method} onChange={setMethod} />
          <label className={labelCls}>
            Note (optional)
            <input value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={200} placeholder="e.g. check #1042" className={field} />
          </label>
          <button type="button" disabled={!method || pending} onClick={() => run(() => recordFee({ ...key, method: method!, note }))} className={btn.primary}>
            {pending ? "Saving…" : method ? `Mark ${money(e.owed)} paid` : "Choose how they paid"}
          </button>
        </div>
      ) : null}

      {adjusting ? (
        <div className="flex flex-col gap-2.5 border-t border-line pt-3">
          <label className="flex min-h-12 items-center gap-3 text-[17px] font-semibold">
            <input type="checkbox" checked={waived} onChange={(ev) => setWaived(ev.target.checked)} className="h-6 w-6 accent-sa-blue" />
            Waive the fee
          </label>
          {waived ? (
            <label className={labelCls}>
              Private note (only leaders see it)
              <input value={waiveNote} onChange={(ev) => setWaiveNote(ev.target.value)} maxLength={200} className={field} />
            </label>
          ) : (
            <label className={labelCls}>
              Amount for this scout (leave empty for {money(seasonAmount)})
              <input value={amount} onChange={(ev) => setAmount(ev.target.value)} inputMode="decimal" placeholder={String(seasonAmount / 100)} className={field} />
            </label>
          )}
          <p className="m-0 text-[14px] text-sa-gray">Parents never see the word “waived”. Their page just says there&apos;s nothing to pay.</p>
          <button type="button" disabled={pending} onClick={() => run(() => adjustFee({ ...key, waived, waiveNote, amount }))} className={btn.primary}>
            {pending ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setAdjusting(false)} className={btn.quiet}>Cancel</button>
        </div>
      ) : !hasPayment ? (
        <button type="button" onClick={() => setAdjusting(true)} className={btn.quiet}>Waive or change the amount</button>
      ) : null}

      {hasPayment ? (
        <button type="button" disabled={pending} onClick={() => window.confirm("Remove this payment? The scout goes back to not paid.") && run(() => clearFee(key))} className={btn.quiet + " text-sa-red"}>
          Remove payment
        </button>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </Sheet>
  );
}

export function SeasonActions({ seasonId, open }: { seasonId: string; open: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const go = (status: "open" | "closed", text: string) => {
    if (!window.confirm(text)) return;
    start(async () => {
      setError("");
      const res = await setSeasonStatus(seasonId, status);
      if (!res.ok) setError(res.error);
    });
  };
  return (
    <div className="flex flex-col gap-2 pt-2">
      {open ? (
        <button type="button" disabled={pending} onClick={() => go("closed", "Close this season? Parents can't report payments on the link any more. Leaders can still record them.")} className={btn.secondary}>
          Close the season
        </button>
      ) : (
        <button type="button" disabled={pending} onClick={() => go("open", "Reopen this season so parents can report payments again?")} className={btn.secondary}>
          Reopen the season
        </button>
      )}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
