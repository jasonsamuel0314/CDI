"use client";

import { useState, useTransition } from "react";
import { Check, Clock, CornerDownRight, X } from "lucide-react";
import { ErrorNote, field } from "./ui";
import { DAYS_LABEL, PICK_LABEL, offeringLabel, periodViews, scheduleIndex, type CampPick, type CampSchedule, type PickStatus } from "@/lib/camp";

export const PICK_TONE: Record<PickStatus, string> = {
  picked: "border-line bg-surface text-ink",
  got_in: "border-ok-border bg-ok-bg text-ok",
  waitlist: "border-pending-border bg-pending-bg text-pending",
  full: "border-full-border bg-full-bg text-full",
};

export function PickChip({ status, label }: { status: PickStatus; label?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${PICK_TONE[status]}`}>
      {status === "got_in" ? <Check size={14} aria-hidden /> : status === "waitlist" ? <Clock size={14} aria-hidden /> : null}
      {label ?? PICK_LABEL[status]}
    </span>
  );
}

type Props = {
  schedule: CampSchedule;
  picks: CampPick[];
  /** Families can't pick (picks closed or not open yet). Full times can still be redone when `redoOnly`. */
  readOnly?: boolean;
  redoOnly?: boolean;
  /** Leaders may also remove a pick that is already registered. */
  leader?: boolean;
  onPick: (offeringId: string) => Promise<string | null>;
  onUnpick: (pickId: string) => Promise<string | null>;
};

/** One row per class period: what the scout picked, how it went, and a list to pick from. */
export function BadgePicker({ schedule, picks, readOnly, redoOnly, leader, onPick, onUnpick }: Props) {
  const ix = scheduleIndex(schedule);
  const views = periodViews(schedule, picks);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<string | null>) =>
    start(async () => {
      setError("");
      const e = await fn();
      if (e) setError(e);
    });
  const name = (p: CampPick) => {
    const o = ix.offering.get(p.offering_id);
    return o ? offeringLabel(o, ix) : "Class";
  };

  return (
    <div className="flex flex-col gap-2.5" aria-busy={pending}>
      <ErrorNote>{error}</ErrorNote>
      {views.map((v) => {
        const canChoose = !readOnly || (redoOnly && v.full.length > 0);
        return (
          <section key={v.period.id} aria-label={v.period.label} className="rounded-2xl border border-line bg-surface p-3">
            <h3 className="m-0 mb-2 text-[15px] font-bold text-sa-blue">{v.period.label}</h3>
            <div className="flex flex-col gap-2">
              {v.full.map((f) => (
                <div key={f.id} className="flex items-center gap-2 text-[15px]">
                  <PickChip status="full" />
                  <span className="line-through decoration-1 opacity-80">{name(f)}</span>
                </div>
              ))}
              {v.continues ? (
                <div className="flex items-center gap-2 text-[15px] text-sa-gray">
                  <CornerDownRight size={16} aria-hidden />
                  <span>{ix.badge.get(ix.offering.get(v.continues.offering_id)?.badge_id ?? "")?.name ?? "Class"} continues</span>
                  {v.continues.status !== "picked" ? <PickChip status={v.continues.status} /> : null}
                </div>
              ) : null}
              {v.lines.map((line) => {
                const prefix = line.half !== "all" ? `${DAYS_LABEL[line.half]}: ` : "";
                const locked = line.pick && line.pick.status !== "picked";
                if (locked || (line.pick && !canChoose)) {
                  return (
                    <div key={line.half} className="flex flex-wrap items-center gap-2">
                      <span className="text-[16px] font-semibold">{name(line.pick!)}</span>
                      <PickChip status={line.pick!.status} label={line.pick!.status === "picked" ? "Picked" : undefined} />
                      {leader ? (
                        <button type="button" disabled={pending} onClick={() => run(() => onUnpick(line.pick!.id))} aria-label={`Remove ${name(line.pick!)}`}
                          className="ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue">
                          <X size={18} aria-hidden />
                        </button>
                      ) : null}
                    </div>
                  );
                }
                if (!canChoose) {
                  return <p key={line.half} className="m-0 text-[15px] text-sa-gray">{prefix}No badge picked</p>;
                }
                const placeholder = v.full.length ? "Pick another badge…" : line.half === "all" ? "Pick a badge…" : `Add a ${DAYS_LABEL[line.half]} class (optional)…`;
                return (
                  <div key={line.half} className="flex items-center gap-2">
                    <label className="flex-1">
                      <span className="sr-only">{v.period.label}{prefix ? ` ${prefix}` : ""}</span>
                      <select
                        value={line.pick?.offering_id ?? ""}
                        disabled={pending}
                        onChange={(e) => e.target.value && run(() => onPick(e.target.value))}
                        className={`${field} ${line.pick ? "font-semibold" : "text-sa-gray"}`}
                      >
                        <option value="">{line.pick ? "" : placeholder}</option>
                        {line.options
                          .map((o) => ({ o, label: offeringLabel(o, ix, { details: true }) }))
                          .sort((a, b) => a.label.localeCompare(b.label))
                          .map(({ o, label }) => (
                            <option key={o.id} value={o.id}>{label}</option>
                          ))}
                      </select>
                    </label>
                    {line.pick ? (
                      <button type="button" disabled={pending} onClick={() => run(() => onUnpick(line.pick!.id))} aria-label={`Clear ${name(line.pick)}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue">
                        <X size={20} aria-hidden />
                      </button>
                    ) : null}
                  </div>
                );
              })}
              {!v.continues && v.lines.length === 0 ? <p className="m-0 text-[15px] text-sa-gray">No classes this period.</p> : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}
