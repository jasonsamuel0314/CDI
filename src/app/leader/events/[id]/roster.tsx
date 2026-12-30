"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { ChevronRight, Phone, Plus, UserRoundX } from "lucide-react";
import { addScoutsToEvent, clearPayment, matchToScout, recordPayment, reviewPayment, setGuests, withdrawRegistration } from "@/app/leader/actions";
import { MethodPicker, Sheet } from "@/components/sheet";
import { Card, ErrorNote, PayBadge, btn, field, labelCls } from "@/components/ui";
import { METHOD_LABEL, money } from "@/lib/format";
import { payState, paymentOf, scoutName, type RegistrationRow } from "@/lib/trips";
import { EMPTY_CAMP_SCOUT } from "@/lib/camp";
import { CAMP_FILTERS, CampBadge, CampSection, CampTotals, campMatches, type CampData, type CampFilter } from "./camp-scout";

type Scout = { id: string; first_name: string; last_name: string; patrol: string | null };
type Filter = "all" | "unpaid" | "reported" | "paid";

export function Roster({ eventId, costCents, rows, troop, allScouts, camp, guestsAllowed = false }: { eventId: string; costCents: number; rows: RegistrationRow[]; troop: Scout[]; allScouts: Scout[]; camp?: CampData | null; guestsAllowed?: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [campFilter, setCampFilter] = useState<CampFilter>("all");
  const campOf = (r: RegistrationRow) => camp?.byReg[r.id] ?? EMPTY_CAMP_SCOUT(r.id);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const free = costCents === 0;

  const shown = useMemo(
    () =>
      rows.filter((r) => {
        if (camp) return campMatches(campFilter, camp.byReg[r.id] ?? EMPTY_CAMP_SCOUT(r.id));
        const s = payState(r, costCents);
        if (filter === "unpaid") return s === "unpaid" || s === "not_received";
        if (filter === "reported") return s === "reported";
        if (filter === "paid") return s === "confirmed";
        return true;
      }),
    [rows, filter, costCents, camp, campFilter],
  );
  const current = rows.find((r) => r.id === openId) ?? null;
  const close = useCallback(() => setOpenId(null), []);
  const closeAdd = useCallback(() => setAdding(false), []);

  return (
    <div className="flex flex-col gap-3">
      {camp && rows.length ? <CampTotals camp={camp} regIds={rows.map((r) => r.id)} /> : null}
      {camp && rows.length ? (
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter">
          {CAMP_FILTERS.map((f) => {
            const n = f.id === "all" ? rows.length : rows.filter((r) => campMatches(f.id, campOf(r))).length;
            return (
              <button key={f.id} type="button" aria-pressed={campFilter === f.id} onClick={() => setCampFilter(f.id)}
                className={`h-10 shrink-0 rounded-full border px-4 text-[15px] font-semibold transition ${campFilter === f.id ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface text-sa-gray"}`}>
                {f.label} {n}
              </button>
            );
          })}
        </div>
      ) : null}

      {!free && rows.length ? (
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter">
          {(["all", "unpaid", "reported", "paid"] as Filter[]).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
              className={`h-10 shrink-0 rounded-full border px-4 text-[15px] font-semibold capitalize transition ${filter === f ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface text-sa-gray"}`}>
              {f === "reported" ? "To confirm" : f}
            </button>
          ))}
        </div>
      ) : null}

      <Card className="overflow-hidden">
        {shown.map((r) => {
          const p = paymentOf(r);
          return (
            <button key={r.id} type="button" onClick={() => setOpenId(r.id)} className="flex min-h-[64px] w-full items-center gap-3 border-b border-sa-blue/10 px-4 py-3 text-left last:border-b-0">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[17px] font-semibold">{scoutName(r)}</span>
                <span className="text-[14px] text-sa-gray">
                  {r.scouts?.patrol ? `${r.scouts.patrol} · ` : ""}
                  {!r.scout_id ? "Not on troop list · " : ""}
                  {r.source === "leader" ? "Added by a leader" : "Signed up by link"}
                  {guestsAllowed && r.guests ? ` · +${r.guests} family` : ""}
                </span>
              </span>
              {camp ? <CampBadge c={campOf(r)} /> : <PayBadge state={payState(r, costCents)} method={p ? METHOD_LABEL[p.method] : null} />}
              <ChevronRight size={20} className="shrink-0 text-sa-pale" aria-hidden />
            </button>
          );
        })}
        {shown.length === 0 ? (
          <p className="m-0 px-4 py-6 text-center text-[16px] text-sa-gray">{rows.length ? "Nobody in this list." : "No scouts signed up yet. Share the link, or add them below."}</p>
        ) : null}
      </Card>

      <button type="button" onClick={() => setAdding(true)} className={btn.secondary}>
        <Plus size={20} aria-hidden /> Add scouts
      </button>

      <RegistrationSheet key={current?.id ?? "none"} reg={current} costCents={costCents} onClose={close} scouts={allScouts} camp={camp ?? null} guestsAllowed={guestsAllowed} />
      <AddSheet open={adding} onClose={closeAdd} eventId={eventId} troop={troop} />
    </div>
  );
}

function RegistrationSheet({ reg, costCents, onClose, scouts, camp, guestsAllowed }: { reg: RegistrationRow | null; costCents: number; onClose: () => void; scouts: Scout[]; camp: CampData | null; guestsAllowed: boolean }) {
  const p = reg ? paymentOf(reg) : null;
  const [mode, setMode] = useState<"view" | "record">(p ? "view" : "record");
  const [method, setMethod] = useState<"venmo" | "zelle" | "cash" | "check" | null>(null);
  const [amount, setAmount] = useState(String((p?.amount_cents ?? costCents) / 100));
  const [note, setNote] = useState("");
  const [matchId, setMatchId] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (!reg) return null;
  const free = costCents === 0;
  const state = payState(reg, costCents);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, closeAfter = true) =>
    start(async () => {
      setError("");
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Try again.");
      else if (closeAfter) onClose();
    });

  const cents = Math.round(Number(amount.replace(/[$,]/g, "")) * 100);

  return (
    <Sheet open onClose={onClose} title={scoutName(reg)}>
      {reg.parent_name || reg.parent_contact ? (
        <div className="rounded-2xl bg-soft px-4 py-3 text-[15px]">
          <div className="text-sa-gray">Parent</div>
          <div className="font-semibold">{reg.parent_name ?? "—"}</div>
          {reg.parent_contact ? (
            <a href={/@/.test(reg.parent_contact) ? `mailto:${reg.parent_contact}` : `tel:${reg.parent_contact.replace(/[^\d+]/g, "")}`} className="mt-1 inline-flex items-center gap-1.5 font-semibold text-sa-blue">
              <Phone size={15} aria-hidden /> {reg.parent_contact}
            </a>
          ) : null}
        </div>
      ) : null}

      {camp ? (
        <CampSection c={camp.byReg[reg.id] ?? EMPTY_CAMP_SCOUT(reg.id)} camp={camp} scoutFirst={reg.scouts?.first_name ?? (reg.typed_name ?? "your scout").split(" ")[0]} />
      ) : null}

      {!free ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[16px] text-sa-gray">Payment</span>
          <PayBadge state={state} method={p ? METHOD_LABEL[p.method] : null} />
        </div>
      ) : null}

      {!free && p && mode === "view" ? (
        <div className="flex flex-col gap-2.5">
          <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-[15px]">
            <div><strong>{money(p.amount_cents)}</strong> by {METHOD_LABEL[p.method]} · {p.entered_by === "parent" ? "reported by parent" : "recorded by a leader"}</div>
            {p.note ? <div className="mt-1 text-sa-gray">&ldquo;{p.note}&rdquo;</div> : null}
          </div>
          {p.status !== "confirmed" ? (
            <button type="button" disabled={pending} onClick={() => run(() => reviewPayment(p.id, "confirmed"))} className={btn.ok + " h-14 text-[18px]"}>
              Confirm — it&apos;s in the {METHOD_LABEL[p.method]} account
            </button>
          ) : null}
          {p.status === "reported" ? (
            <button type="button" disabled={pending} onClick={() => run(() => reviewPayment(p.id, "not_received"))} className={btn.secondary}>
              Not received
            </button>
          ) : null}
          {p.status !== "reported" && p.entered_by === "parent" ? (
            <button type="button" disabled={pending} onClick={() => run(() => reviewPayment(p.id, "reported"))} className={btn.quiet}>
              Undo — back to &ldquo;reported&rdquo;
            </button>
          ) : null}
          <button type="button" onClick={() => { setMode("record"); setMethod(p.method); }} className={btn.quiet}>Change payment</button>
          <button type="button" disabled={pending} onClick={() => run(() => clearPayment(reg.id))} className={btn.quiet + " text-sa-red"}>
            Set back to unpaid
          </button>
        </div>
      ) : null}

      {!free && mode === "record" ? (
        <div className="flex flex-col gap-3">
          <div className="text-[16px] font-semibold">Record a payment you received</div>
          <MethodPicker value={method} onChange={setMethod} />
          <div className="grid grid-cols-2 gap-3">
            <label className={labelCls}>
              Amount
              <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className={field} />
            </label>
            <label className={labelCls}>
              Note (optional)
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Check #" className={field} />
            </label>
          </div>
          <button
            type="button"
            disabled={!method || pending || !Number.isFinite(cents) || cents < 0}
            onClick={() => run(() => recordPayment({ registrationId: reg.id, method: method!, amountCents: cents, note }))}
            className={btn.primary}
          >
            {pending ? "Saving…" : "Mark paid"}
          </button>
          {p ? <button type="button" onClick={() => setMode("view")} className={btn.quiet}>Cancel</button> : null}
        </div>
      ) : null}

      {!reg.scout_id ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
          <div className="text-[15px] font-semibold">Match to a scout on the troop list</div>
          <select value={matchId} onChange={(e) => setMatchId(e.target.value)} className={field}>
            <option value="">Choose a scout…</option>
            {scouts.map((s) => <option key={s.id} value={s.id}>{s.first_name} {s.last_name}</option>)}
          </select>
          <button type="button" disabled={!matchId || pending} onClick={() => run(() => matchToScout(reg.id, matchId))} className={btn.secondary}>Match</button>
          <p className="m-0 text-[13px] text-sa-gray">Not on the list? Add them on the Scouts tab first.</p>
        </div>
      ) : null}

      {guestsAllowed ? (
        <div className="flex items-center gap-3 rounded-2xl bg-soft px-4 py-3">
          <div id="guests-label" className="min-w-0 flex-1 text-[16px] font-semibold">Family members coming</div>
          <div role="group" aria-labelledby="guests-label" className="flex items-center gap-2">
            <button type="button" aria-label="One fewer" disabled={pending || reg.guests === 0} onClick={() => run(() => setGuests(reg.id, reg.guests - 1), false)} className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-[22px] font-bold text-sa-blue disabled:opacity-40">−</button>
            <span aria-live="polite" className="w-7 text-center text-[20px] font-extrabold tabular-nums">{reg.guests}</span>
            <button type="button" aria-label="One more" disabled={pending || reg.guests >= 10} onClick={() => run(() => setGuests(reg.id, reg.guests + 1), false)} className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-[22px] font-bold text-sa-blue disabled:opacity-40">+</button>
          </div>
        </div>
      ) : null}

      <ErrorNote>{error}</ErrorNote>

      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm(`Take ${scoutName(reg)} off this ${camp ? "camp" : "trip"}? Handle any refund outside the site.`)) run(() => withdrawRegistration(reg.id));
        }}
        className={btn.quiet + " text-sa-red"}
      >
        <UserRoundX size={18} aria-hidden className="mr-1.5" /> Remove from trip
      </button>
    </Sheet>
  );
}

function AddSheet({ open, onClose, eventId, troop }: { open: boolean; onClose: () => void; eventId: string; troop: Scout[] }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const count = picked.size + (typed.trim() ? 1 : 0);
  const toggle = (id: string) => setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <Sheet open={open} onClose={onClose} title="Add scouts to this trip">
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        {troop.map((s) => (
          <label key={s.id} className="flex min-h-[54px] cursor-pointer items-center gap-3 border-b border-sa-blue/10 px-4 last:border-b-0">
            <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} className="h-6 w-6 accent-sa-blue" />
            <span className="flex-1 text-[17px]">{s.first_name} {s.last_name}</span>
            {s.patrol ? <span className="text-[14px] text-sa-gray">{s.patrol}</span> : null}
          </label>
        ))}
        {troop.length === 0 ? <p className="m-0 p-4 text-[15px] text-sa-gray">Everyone on the troop list is already going.</p> : null}
      </div>
      <label className={labelCls}>
        Or type a name (not on the troop list)
        <input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={80} className={field} />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <button
        type="button"
        disabled={count === 0 || pending}
        onClick={() =>
          start(async () => {
            setError("");
            const res = await addScoutsToEvent(eventId, [...picked], typed);
            if (!res.ok) return setError(res.error);
            setPicked(new Set());
            setTyped("");
            onClose();
          })
        }
        className={btn.primary}
      >
        {pending ? "Adding…" : count ? `Add ${count} scout${count === 1 ? "" : "s"}` : "Choose scouts"}
      </button>
    </Sheet>
  );
}
