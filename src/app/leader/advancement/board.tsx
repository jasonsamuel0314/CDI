"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Plus } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { ErrorNote, PageTitle, btn, field, labelCls } from "@/components/ui";
import { longDate, shortDate } from "@/lib/format";
import { DONE_DAYS, RANKS, type AdvancementRow, type Stage, type Step } from "@/lib/advancement";
import { addAdvancement, completeStep, planStep, removeAdvancement, undoStep } from "./actions";

export type ScoutOption = { id: string; first_name: string; last_name: string; patrol: string | null };

const COLUMNS: { stage: Stage; title: string; tab: string; empty: string }[] = [
  { stage: "conference", title: "Needs Scoutmaster conference", tab: "Conference", empty: "No one is waiting for a conference. Tap the red button when a scout is ready." },
  { stage: "board", title: "Needs Board of Review", tab: "Board", empty: "No one is waiting for a board." },
  { stage: "done", title: `Done · last ${DONE_DAYS} days`, tab: "Done", empty: `Finished boards show here for ${DONE_DAYS} days.` },
];

type Dialog =
  | { kind: "add" }
  | { kind: "done"; row: AdvancementRow; step: Step }
  | { kind: "plan"; row: AdvancementRow; step: Step };

const name = (r: AdvancementRow) => (r.scouts ? `${r.scouts.first_name} ${r.scouts.last_name}` : "A scout no longer on the roster");
const first = (full: string | undefined) => (full ? full.split(" ")[0] : "");

export function Board({ items, scouts, today }: { items: AdvancementRow[]; scouts: ScoutOption[]; today: string }) {
  const [tab, setTab] = useState<Stage>("conference");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);

  const byStage = useMemo(() => {
    const sorted = (stage: Stage) => {
      const list = items.filter((r) => r.stage === stage);
      if (stage === "conference") return list.sort((a, b) => a.ready_on.localeCompare(b.ready_on));
      if (stage === "board") return list.sort((a, b) => (a.conference_on ?? "").localeCompare(b.conference_on ?? ""));
      return list.sort((a, b) => (b.board_on ?? "").localeCompare(a.board_on ?? ""));
    };
    return { conference: sorted("conference"), board: sorted("board"), done: sorted("done") };
  }, [items]);

  return (
    // On wide screens the three columns get more room than the usual page width.
    <div className="anim-fade-up flex flex-col gap-4 lg:relative lg:left-1/2 lg:w-[min(1080px,calc(100vw-48px))] lg:-translate-x-1/2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageTitle sub="Who needs a Scoutmaster conference or a Board of Review.">Conferences &amp; boards</PageTitle>
        <button type="button" onClick={() => setDialog({ kind: "add" })} className={btn.cta + " h-12 w-full text-[17px] sm:w-auto"}>
          <Plus size={20} aria-hidden /> Scout is ready for a conference
        </button>
      </div>

      <div role="tablist" aria-label="Columns" className="glass grid grid-cols-3 rounded-2xl p-1 lg:hidden">
        {COLUMNS.map((c) => (
          <button
            key={c.stage}
            type="button"
            role="tab"
            aria-selected={tab === c.stage}
            onClick={() => setTab(c.stage)}
            className={`flex h-14 flex-col items-center justify-center rounded-xl text-[15px] font-semibold leading-tight transition ${tab === c.stage ? "bg-surface text-sa-blue shadow" : "text-sa-gray"}`}
          >
            {c.tab}
            <span className="text-[13px] font-bold">{byStage[c.stage].length}</span>
          </button>
        ))}
      </div>

      <div className="lg:grid lg:grid-cols-3 lg:items-start lg:gap-4">
        {COLUMNS.map((c) => (
          <section
            key={c.stage}
            aria-label={c.title}
            className={`${tab === c.stage ? "flex" : "hidden"} flex-col gap-3 lg:flex lg:rounded-[22px] lg:border lg:border-line lg:bg-soft/60 lg:p-3`}
          >
            <h2 className="m-0 hidden items-center justify-between gap-2 px-1.5 pt-1 text-[16px] font-bold lg:flex">
              {c.title}
              <span className={`rounded-full px-2.5 py-0.5 text-[13px] text-white ${c.stage === "done" ? "bg-ok" : "bg-sa-blue"}`}>{byStage[c.stage].length}</span>
            </h2>
            {byStage[c.stage].length === 0 ? (
              <p className="m-0 rounded-[18px] border border-dashed border-line p-5 text-center text-[16px] text-sa-gray">{c.empty}</p>
            ) : (
              byStage[c.stage].map((r) => <ScoutCard key={r.id} row={r} onDialog={setDialog} />)
            )}
          </section>
        ))}
      </div>

      {dialog?.kind === "add" ? <AddSheet scouts={scouts} onClose={close} /> : null}
      {dialog?.kind === "done" ? <DoneSheet row={dialog.row} step={dialog.step} today={today} onClose={close} /> : null}
      {dialog?.kind === "plan" ? <PlanSheet row={dialog.row} step={dialog.step} onClose={close} /> : null}
    </div>
  );
}

function ScoutCard({ row: r, onDialog }: { row: AdvancementRow; onDialog: (d: Dialog) => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (question: string, action: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    if (!window.confirm(question)) return;
    start(async () => {
      setError("");
      const res = await action();
      if (!res.ok) setError(res.error);
    });
  };
  const step: Step | null = r.stage === "done" ? null : r.stage;
  const planned = step === "conference" ? r.conference_planned_on : step === "board" ? r.board_planned_on : null;
  const plannedNote = step === "conference" ? r.conference_plan_note : step === "board" ? r.board_plan_note : null;

  return (
    <article className="rounded-[18px] border border-line bg-surface p-4 shadow-[0_6px_18px_rgba(0,40,90,.07)]">
      <div className="text-[18px] font-bold leading-tight">{name(r)}</div>
      <span className="mt-1.5 inline-block rounded-full bg-sa-blue/10 px-2.5 py-0.5 text-[14px] font-bold text-sa-blue">{r.rank}</span>
      <div className="mt-2 flex flex-col gap-0.5 text-[15px] leading-snug text-sa-gray">
        {r.stage === "conference" ? <span>Ready since {shortDate(r.ready_on)}</span> : null}
        {r.stage === "board" && r.conference_on ? (
          <span>Conference done {shortDate(r.conference_on)}{r.conference_leader ? ` with ${first(r.conference_leader.name)}` : ""}</span>
        ) : null}
        {r.stage === "done" && r.board_on && r.conference_on ? (
          <span>
            <Check size={16} strokeWidth={3} className="mr-1 inline align-[-2px] text-ok" aria-hidden />
            Board {shortDate(r.board_on)} · conference {shortDate(r.conference_on)}
          </span>
        ) : null}
        {step ? (
          planned || plannedNote ? (
            <span className="font-semibold text-pending">
              Planned: {planned ? longDate(planned).replace(/, \d{4}$/, "") : ""}
              {planned && plannedNote ? " · " : ""}
              {plannedNote}
            </span>
          ) : (
            <span>Not planned yet</span>
          )
        ) : null}
        {r.rank === "Eagle" && r.stage !== "done" ? <span className="text-[14px]">Eagle boards are set up with the district.</span> : null}
      </div>

      {step ? (
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
          <button type="button" disabled={pending} onClick={() => onDialog({ kind: "done", row: r, step })} className={btn.primary + " h-12 px-3 text-[16px]"}>
            {step === "conference" ? "Conference done" : "Board done"}
          </button>
          <button type="button" disabled={pending} onClick={() => onDialog({ kind: "plan", row: r, step })} className={btn.secondary + " h-12 px-4 text-[16px]"}>
            Plan
          </button>
        </div>
      ) : null}

      <div className="mt-1 flex flex-wrap gap-x-1">
        {r.stage !== "conference" ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(`Undo the ${r.stage === "done" ? "board" : "conference"} for ${name(r)}?`, () => undoStep(r.id))}
            className={btn.quiet + " min-h-10 px-1.5 text-[15px]"}
          >
            Undo {r.stage === "done" ? "board" : "conference"}
          </button>
        ) : null}
        {r.stage !== "done" ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(`Take ${name(r)} off the list for ${r.rank}?`, () => removeAdvancement(r.id))}
            className={btn.quiet + " min-h-10 px-1.5 text-[15px] text-sa-gray"}
          >
            Remove
          </button>
        ) : null}
      </div>
      <ErrorNote>{error}</ErrorNote>
    </article>
  );
}

function useAction(onClose: () => void) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const go = (action: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    start(async () => {
      setError("");
      const res = await action();
      if (res.ok) onClose();
      else setError(res.error);
    });
  return { pending, error, go };
}

function AddSheet({ scouts, onClose }: { scouts: ScoutOption[]; onClose: () => void }) {
  const [scoutId, setScoutId] = useState("");
  const [rank, setRank] = useState("");
  const { pending, error, go } = useAction(onClose);
  return (
    <Sheet open onClose={onClose} title="Scout is ready for a conference">
      <label className={labelCls}>
        Scout
        <select value={scoutId} onChange={(e) => setScoutId(e.target.value)} className={field}>
          <option value="">Choose a scout…</option>
          {scouts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.last_name}, {s.first_name}
              {s.patrol ? ` (${s.patrol})` : ""}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 text-[14px] text-sa-gray">Rank they&apos;re working on</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {RANKS.map((rk) => (
            <button
              key={rk}
              type="button"
              aria-pressed={rank === rk}
              onClick={() => setRank(rk)}
              className={`min-h-12 rounded-xl border px-2 text-[16px] font-semibold transition ${rank === rk ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface text-ink"}`}
            >
              {rk}
            </button>
          ))}
        </div>
      </fieldset>
      {scouts.length === 0 ? <p className="m-0 text-[15px] text-sa-gray">No scouts yet. Add or import them on the Roster tab first.</p> : null}
      <ErrorNote>{error}</ErrorNote>
      <button type="button" disabled={pending || !scoutId || !rank} onClick={() => go(() => addAdvancement(scoutId, rank))} className={btn.primary}>
        {pending ? "Adding…" : "Add to the conference list"}
      </button>
    </Sheet>
  );
}

function DoneSheet({ row, step, today, onClose }: { row: AdvancementRow; step: Step; today: string; onClose: () => void }) {
  const planned = step === "conference" ? row.conference_planned_on : row.board_planned_on;
  const [date, setDate] = useState(planned && planned <= today ? planned : today);
  const { pending, error, go } = useAction(onClose);
  const what = step === "conference" ? "Scoutmaster conference" : "Board of Review";
  return (
    <Sheet open onClose={onClose} title={`${what} done`}>
      <p className="m-0 text-[17px]">
        <strong>{name(row)}</strong> · {row.rank}
      </p>
      <label className={labelCls}>
        Date it happened
        <input type="date" value={date} max={today} min={step === "board" ? (row.conference_on ?? undefined) : undefined} onChange={(e) => setDate(e.target.value)} className={field} />
      </label>
      <p className="m-0 text-[15px] text-sa-gray">
        {step === "conference" ? "They'll move to Needs Board of Review." : `They'll move to Done and drop off ${DONE_DAYS} days after the board.`}
      </p>
      <ErrorNote>{error}</ErrorNote>
      <button type="button" disabled={pending || !date} onClick={() => go(() => completeStep(row.id, step, date))} className={btn.ok + " h-14 text-[18px]"}>
        <Check size={20} strokeWidth={3} aria-hidden /> {pending ? "Saving…" : `Mark ${step} done`}
      </button>
    </Sheet>
  );
}

function PlanSheet({ row, step, onClose }: { row: AdvancementRow; step: Step; onClose: () => void }) {
  const [date, setDate] = useState((step === "conference" ? row.conference_planned_on : row.board_planned_on) ?? "");
  const [note, setNote] = useState((step === "conference" ? row.conference_plan_note : row.board_plan_note) ?? "");
  const { pending, error, go } = useAction(onClose);
  const hasPlan = Boolean(step === "conference" ? row.conference_planned_on || row.conference_plan_note : row.board_planned_on || row.board_plan_note);
  return (
    <Sheet open onClose={onClose} title={step === "conference" ? "Plan the conference" : "Plan the board"}>
      <p className="m-0 text-[17px]">
        <strong>{name(row)}</strong> · {row.rank}
      </p>
      <label className={labelCls}>
        Date
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
      </label>
      <label className={labelCls}>
        Note (optional)
        <input value={note} maxLength={120} placeholder="e.g. at the troop meeting" onChange={(e) => setNote(e.target.value)} className={field} />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <button type="button" disabled={pending || (!date && !note.trim())} onClick={() => go(() => planStep(row.id, step, date, note))} className={btn.primary}>
        {pending ? "Saving…" : "Save plan"}
      </button>
      {hasPlan ? (
        <button type="button" disabled={pending} onClick={() => go(() => planStep(row.id, step, "", ""))} className={btn.quiet}>
          Clear the plan
        </button>
      ) : null}
    </Sheet>
  );
}
