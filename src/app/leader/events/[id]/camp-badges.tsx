"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Clock, CornerDownRight, FileUp, Link2, Pencil, Plus, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { CopyButton } from "@/components/copy-button";
import { BadgePicker, PickChip } from "@/components/badge-picker";
import { ErrorNote, btn, field } from "@/components/ui";
import {
  CELL_LABEL, DAYS_LABEL, campReminder, draftFromSchedule, isRepick, offeringLabel, periodViews, pickProgress, scheduleIndex,
  type CampPick, type CampSchedule, type CampScout, type CellValue, type DraftBadge, type PickProgress, type PickStatus, type ScheduleDraft,
} from "@/lib/camp";
import { leaderPick, leaderUnpick, newFamilyLink, readCampSchedule, saveCampSchedule, setPickStatus } from "./camp-actions";

export type BadgeScout = { registrationId: string; name: string; first: string; camp: CampScout };
export type BadgeData = {
  eventId: string;
  title: string;
  today: string;
  picksDue: string | null;
  siteUrl: string;
  schedule: CampSchedule;
  picks: CampPick[];
  scouts: BadgeScout[];
};

const familyUrl = (d: BadgeData, s: BadgeScout) => (s.camp.family_token ? `${d.siteUrl}/camp/${s.camp.family_token}` : null);
const picksOf = (d: BadgeData, regId: string) => d.picks.filter((p) => p.registration_id === regId);

type Summary = { s: BadgeScout; picks: CampPick[]; p: PickProgress; paid: boolean };

function summaries(d: BadgeData): Summary[] {
  return d.scouts.map((s) => {
    const picks = picksOf(d, s.registrationId);
    return { s, picks, p: pickProgress(d.schedule, picks), paid: !!s.camp.paid_in_full_on };
  });
}

/** Chips under a scout's name: what's left to do. */
export function ProgressChips({ x }: { x: Summary }) {
  const { p, paid } = x;
  if (!x.picks.length) return <Tag tone="plain">Hasn&apos;t picked yet</Tag>;
  const tags: React.ReactNode[] = [];
  if (!paid) tags.push(<Tag key="hold" tone="plain">Not paid yet · on hold</Tag>);
  if (paid && p.toRegister) tags.push(<Tag key="reg" tone="blue">{p.toRegister} to register</Tag>);
  if (p.waitlist) tags.push(<Tag key="wait" tone="pending">{p.waitlist} waitlist</Tag>);
  if (p.waitingOnFamily) tags.push(<Tag key="fam" tone="full">{p.waitingOnFamily} waiting on family</Tag>);
  if (paid && !p.toRegister && !p.waitlist && !p.waitingOnFamily) tags.push(<Tag key="ok" tone="ok"><Check size={13} aria-hidden /> All set</Tag>);
  return <>{tags}</>;
}

const TAG = {
  ok: "border-ok-border bg-ok-bg text-ok",
  pending: "border-pending-border bg-pending-bg text-pending",
  full: "border-full-border bg-full-bg text-full",
  blue: "border-sa-blue/25 bg-sa-blue/[.07] text-sa-blue",
  plain: "border-line bg-soft text-sa-gray",
};
function Tag({ tone, children }: { tone: keyof typeof TAG; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12.5px] font-semibold ${TAG[tone]}`}>{children}</span>;
}

function NoSchedule() {
  return (
    <p className="m-0 rounded-2xl bg-sa-blue/10 px-4 py-3 text-[16px]">
      Load the camp&apos;s badge schedule on the <strong>Classes</strong> tab first. Then families can pick badges on their camp page.
    </p>
  );
}

// ---------------------------------------------------------------------------
// Picks: the old Google Sheet, one row per scout and one column per period
// ---------------------------------------------------------------------------

type PickFilter = "all" | "none" | "hold" | "register" | "done" | "redo";
const PICK_FILTERS: { id: PickFilter; label: string; test: (x: Summary) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "none", label: "Haven't picked", test: (x) => !x.picks.length },
  { id: "hold", label: "Picked, not paid yet", test: (x) => x.picks.length > 0 && !x.paid },
  { id: "register", label: "Still to register", test: (x) => x.paid && x.p.toRegister > 0 },
  { id: "done", label: "All set", test: (x) => x.paid && x.picks.length > 0 && !x.p.toRegister && !x.p.waitlist && !x.p.waitingOnFamily },
  { id: "redo", label: "Has orange to redo", test: (x) => x.p.waitingOnFamily > 0 },
];

export function PicksTab({ d }: { d: BadgeData }) {
  const [filter, setFilter] = useState<PickFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const all = useMemo(() => summaries(d), [d]);
  const ix = useMemo(() => scheduleIndex(d.schedule), [d.schedule]);
  const periods = [...d.schedule.periods].sort((a, b) => a.sort - b.sort);
  if (!periods.length) return <NoSchedule />;
  const shown = all.filter(PICK_FILTERS.find((f) => f.id === filter)!.test);
  const open = all.find((x) => x.s.registrationId === openId) ?? null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {PICK_FILTERS.map((f) => {
          const n = all.filter(f.test).length;
          return (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
              className={`min-h-10 rounded-full border px-3 text-[14px] font-semibold ${filter === f.id ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface text-sa-blue"}`}>
              {f.label} ({n})
            </button>
          );
        })}
      </div>
      {!shown.length ? <p className="m-0 px-1 text-[15px] text-sa-gray">No scouts here.</p> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface [contain:paint]">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line bg-soft">
                <th className="sticky left-0 z-10 min-w-[150px] bg-soft px-3 py-2 font-bold">Scout</th>
                {periods.map((p) => <th key={p.id} className="min-w-[110px] px-2 py-2 font-bold text-sa-blue">{p.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {shown.map((x) => {
                const views = periodViews(d.schedule, x.picks);
                return (
                  <tr key={x.s.registrationId} className="border-b border-line/70 align-top last:border-b-0">
                    <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-2 font-normal">
                      <button type="button" onClick={() => setOpenId(x.s.registrationId)} className="text-left text-[15px] font-bold text-sa-blue underline-offset-2 hover:underline">
                        {x.s.name}
                      </button>
                      <div className="mt-1 flex flex-wrap gap-1"><ProgressChips x={x} /></div>
                    </th>
                    {views.map((v) => (
                      <td key={v.period.id} className="px-1.5 py-1.5">
                        <div className="flex flex-col gap-1">
                          {v.continues ? <Cell status={v.continues.status} cont>{ix.badge.get(ix.offering.get(v.continues.offering_id)!.badge_id)?.name}</Cell> : null}
                          {v.lines.filter((l) => l.pick).map((l) => (
                            <Cell key={l.half} status={l.pick!.status} repick={isRepick(l.pick!, x.picks, d.schedule)}>
                              {l.half !== "all" ? `${DAYS_LABEL[l.half]}: ` : ""}{ix.badge.get(ix.offering.get(l.pick!.offering_id)!.badge_id)?.name}
                            </Cell>
                          ))}
                          {v.full.map((f) => <Cell key={f.id} status="full">{ix.badge.get(ix.offering.get(f.offering_id)!.badge_id)?.name}</Cell>)}
                          {!v.continues && !v.lines.some((l) => l.pick) && !v.full.length ? <span className="px-1 text-sa-gray">—</span> : null}
                        </div>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="m-0 flex flex-wrap gap-2 px-1 text-[13px] text-sa-gray">
        <PickChip status="picked" /> <PickChip status="got_in" /> <PickChip status="waitlist" /> <PickChip status="full" />
      </p>
      <ScoutSheet d={d} x={open} onClose={() => setOpenId(null)} />
    </div>
  );
}

function Cell({ status, cont, repick, children }: { status: PickStatus; cont?: boolean; repick?: boolean; children: React.ReactNode }) {
  const tone: Record<PickStatus, string> = {
    picked: "border-line bg-surface",
    got_in: "border-ok-border bg-ok-bg text-ok",
    waitlist: "border-pending-border bg-pending-bg text-pending",
    full: "border-full-border bg-full-bg text-full line-through",
  };
  return (
    <span className={`flex items-center gap-1 rounded-lg border px-1.5 py-1 font-semibold leading-tight ${tone[status]}`}>
      {cont ? <CornerDownRight size={13} className="shrink-0" aria-label="continues" /> : null}
      <span>{children}</span>
      {repick ? <Sparkles size={13} className="shrink-0 text-sa-blue" aria-label="new pick from the family" /> : null}
    </span>
  );
}

/** A scout's picks, with the camp page link, a reminder, and status buttons. */
function ScoutSheet({ d, x, onClose }: { d: BadgeData; x: Summary | null; onClose: () => void }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (!x) return null;
  const url = familyUrl(d, x.s);
  const regId = x.s.registrationId;
  return (
    <Sheet open onClose={onClose} title={`${x.s.name}'s badges`}>
      <div className="flex flex-wrap gap-1.5"><ProgressChips x={x} /></div>
      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
        <span className="text-[14px] text-sa-gray">Family camp page (picks and results)</span>
        {url ? (
          <div className="grid grid-cols-2 gap-2">
            <CopyButton value={url} label="Copy link" />
            <CopyButton value={campReminder({ scoutFirst: x.s.first, title: d.title, familyUrl: url, picksDue: d.picksDue, today: d.today })} label="Copy reminder" />
          </div>
        ) : null}
        <button type="button" disabled={pending} className={btn.quiet + " self-start px-0 text-[15px]"}
          onClick={() => {
            if (url && !window.confirm("Make a new link? The old link will stop working.")) return;
            start(async () => {
              setError("");
              const r = await newFamilyLink(regId);
              if (!r.ok) setError(r.error);
            });
          }}>
          {url ? <><RefreshCw size={16} aria-hidden className="mr-1.5" /> Make a new link</> : <><Link2 size={16} aria-hidden className="mr-1.5" /> Make the link</>}
        </button>
        <ErrorNote>{error}</ErrorNote>
      </div>
      <StatusList d={d} picks={x.picks} />
      <h3 className="m-0 text-[17px] font-bold">Change picks for the family</h3>
      <BadgePicker
        schedule={d.schedule}
        picks={x.picks}
        leader
        onPick={async (offeringId) => { const r = await leaderPick({ registrationId: regId, offeringId }); return r.ok ? null : r.error; }}
        onUnpick={async (id) => { const r = await leaderUnpick(id); return r.ok ? null : r.error; }}
      />
    </Sheet>
  );
}

/** Got in / Waitlist / Full buttons for each pick. */
function StatusList({ d, picks }: { d: BadgeData; picks: CampPick[] }) {
  const ix = scheduleIndex(d.schedule);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  const rows = picks
    .filter((p) => ix.offering.has(p.offering_id))
    .sort((a, b) => ix.sortOf(ix.offering.get(a.offering_id)!) - ix.sortOf(ix.offering.get(b.offering_id)!));
  if (!rows.length) return null;
  const set = (pickId: string, status: PickStatus, key: string) => {
    setBusy(key);
    start(async () => {
      setError("");
      const r = await setPickStatus({ pickId, status });
      if (!r.ok) setError(r.error);
      setBusy(null);
    });
  };
  const choices: { status: PickStatus; label: string; icon: React.ReactNode; on: string }[] = [
    { status: "got_in", label: "Got in", icon: <Check size={16} aria-hidden />, on: "border-ok bg-ok text-white" },
    { status: "waitlist", label: "Waitlist", icon: <Clock size={16} aria-hidden />, on: "border-pending bg-pending text-white" },
    { status: "full", label: "Full", icon: <X size={16} aria-hidden />, on: "border-full bg-full text-white" },
  ];
  return (
    <div className="flex flex-col gap-2">
      <ErrorNote>{error}</ErrorNote>
      {rows.map((p) => {
        const o = ix.offering.get(p.offering_id)!;
        return (
          <div key={p.id} className="rounded-2xl border border-line bg-surface p-3">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-[16px] font-bold">{offeringLabel(o, ix)}</span>
              <span className="text-[14px] text-sa-gray">{ix.period.get(o.period_id)?.label}</span>
              {isRepick(p, picks, d.schedule) ? <span className="text-[13px] font-semibold text-sa-blue">New pick from the family</span> : null}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {choices.map((c) => {
                const on = p.status === c.status;
                return (
                  <button key={c.status} type="button" aria-pressed={on} disabled={!!busy}
                    onClick={() => set(p.id, on ? "picked" : c.status, p.id + c.status)}
                    className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 text-[15px] font-bold transition ${on ? c.on : "border-line bg-surface text-ink"}`}>
                    {c.icon} {busy === p.id + c.status ? "…" : c.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Register: the work list while registering on the council portal
// ---------------------------------------------------------------------------

export function RegisterTab({ d }: { d: BadgeData }) {
  const [view, setView] = useState<"todo" | "done">("todo");
  const [openId, setOpenId] = useState<string | null>(null);
  const all = useMemo(() => summaries(d), [d]);
  if (!d.schedule.periods.length) return <NoSchedule />;
  const paid = all.filter((x) => x.paid && x.picks.length);
  const todo = paid.filter((x) => x.p.toRegister || x.p.waitlist);
  const done = paid.filter((x) => !x.p.toRegister && !x.p.waitlist);
  const onHold = all.filter((x) => !x.paid && x.picks.length);
  const total = (k: keyof PickProgress) => paid.reduce((n, x) => n + x.p[k], 0);
  const open = all.find((x) => x.s.registrationId === openId) ?? null;

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 rounded-2xl bg-soft px-4 py-3 text-[15px] font-semibold">
        {total("toRegister")} to register · {total("gotIn")} got in · {total("waitlist")} waitlist · {total("waitingOnFamily")} couldn&apos;t get in
      </p>
      <div role="tablist" className="glass grid grid-cols-2 rounded-2xl p-1">
        {([["todo", `Still to do (${todo.length})`], ["done", `Done (${done.length})`]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
            className={`flex h-11 items-center justify-center rounded-xl text-[16px] font-semibold ${view === id ? "bg-surface text-sa-blue shadow" : "text-sa-gray"}`}>
            {label}
          </button>
        ))}
      </div>

      {view === "todo" ? (
        todo.length ? todo.map((x) => (
          <section key={x.s.registrationId} className="flex flex-col gap-2 rounded-[20px] bg-soft p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setOpenId(x.s.registrationId)} className="text-[18px] font-extrabold text-sa-blue">{x.s.name}</button>
              <ProgressChips x={x} />
            </div>
            <StatusList d={d} picks={x.picks} />
          </section>
        )) : <p className="m-0 px-1 text-[16px] text-sa-gray">Nothing left to register. Nice work!</p>
      ) : done.length ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          {done.map((x) => (
            <button key={x.s.registrationId} type="button" onClick={() => setOpenId(x.s.registrationId)}
              className="flex min-h-[52px] w-full items-center gap-2 border-b border-line/70 px-4 text-left last:border-b-0">
              <Check size={18} className="text-ok" aria-hidden />
              <span className="flex-1 text-[16px] font-semibold">{x.s.name}</span>
              <span className="text-[14px] text-sa-gray">{x.p.gotIn} got in{x.p.waitingOnFamily ? ` · ${x.p.waitingOnFamily} waiting on family` : ""}</span>
            </button>
          ))}
        </div>
      ) : <p className="m-0 px-1 text-[16px] text-sa-gray">No one is finished yet.</p>}

      {onHold.length ? (
        <p className="m-0 rounded-2xl border border-line bg-surface px-4 py-3 text-[15px]">
          <strong>On hold until paid in full:</strong> {onHold.map((x) => `${x.s.name} (${x.p.picked})`).join(", ")}
        </p>
      ) : null}
      <ScoutSheet d={d} x={open} onClose={() => setOpenId(null)} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Classes: the schedule (upload, check and fix) and how many scouts want each class
// ---------------------------------------------------------------------------

export function ClassesTab({ d }: { d: BadgeData }) {
  const [draft, setDraft] = useState<{ draft: ScheduleDraft; source: string; skipped: string[] } | null>(null);
  const hasSchedule = d.schedule.periods.length > 0;
  if (draft) return <ScheduleEditor d={d} start={draft} onDone={() => setDraft(null)} />;
  return (
    <div className="flex flex-col gap-3">
      <Upload d={d} onRead={(r) => setDraft(r)} hasSchedule={hasSchedule} />
      {hasSchedule ? (
        <>
          <div className="flex items-center gap-2">
            <h2 className="m-0 flex-1 text-[19px] font-extrabold">Classes and how many want each</h2>
            <button type="button" onClick={() => setDraft({ draft: draftFromSchedule(d.schedule), source: "edited by hand", skipped: [] })} className={btn.secondary}>
              <Pencil size={17} aria-hidden /> Edit
            </button>
          </div>
          <Demand d={d} />
        </>
      ) : (
        <button type="button" className={btn.quiet + " self-start"}
          onClick={() => setDraft({ draft: { periods: ["9:00–9:50 AM"], badges: [] }, source: "typed in", skipped: [] })}>
          Or type the schedule in by hand
        </button>
      )}
    </div>
  );
}

function Upload({ d, onRead, hasSchedule }: { d: BadgeData; hasSchedule: boolean; onRead: (r: { draft: ScheduleDraft; source: string; skipped: string[] }) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
      <h2 className="m-0 flex items-center gap-2 text-[18px] font-extrabold"><FileUp size={20} className="text-sa-blue" aria-hidden /> {hasSchedule ? "Upload a new schedule PDF" : "Load the badge schedule"}</h2>
      <p className="m-0 text-[15px] text-sa-gray">
        Choose the camp&apos;s master schedule PDF. Claude reads it into a table, and you check it before anything is saved. The PDF isn&apos;t kept.
      </p>
      <input type="file" accept="application/pdf,.pdf" aria-label="Schedule PDF" onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="text-[15px] file:mr-3 file:h-11 file:rounded-xl file:border file:border-line file:bg-soft file:px-3 file:font-semibold file:text-sa-blue" />
      <button type="button" disabled={!file || pending} className={btn.primary}
        onClick={() => start(async () => {
          setError("");
          const fd = new FormData();
          fd.set("eventId", d.eventId);
          fd.set("file", file!);
          const r = await readCampSchedule(fd);
          if (!r.ok) return setError(r.error);
          onRead({ draft: r.draft, source: `read from ${r.fileName}`, skipped: r.skipped });
        })}>
        {pending ? "Reading the schedule… (about a minute)" : "Read the schedule"}
      </button>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

function Demand({ d }: { d: BadgeData }) {
  const ix = scheduleIndex(d.schedule);
  const periods = [...d.schedule.periods].sort((a, b) => a.sort - b.sort);
  const count = new Map<string, number>();
  for (const p of d.picks) if (p.status !== "full") count.set(p.offering_id, (count.get(p.offering_id) ?? 0) + 1);
  const badges = [...d.schedule.badges].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface [contain:paint]">
      <table className="w-full min-w-[600px] border-collapse text-[13.5px]">
        <thead>
          <tr className="border-b border-line bg-soft text-left">
            <th className="sticky left-0 z-10 min-w-[160px] bg-soft px-3 py-2">Badge</th>
            {periods.map((p) => <th key={p.id} className="px-2 py-2 text-sa-blue">{p.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {badges.map((b) => (
            <tr key={b.id} className="border-b border-line/70 last:border-b-0">
              <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-1.5 text-left font-semibold">
                {b.name}{b.prereq ? " ★" : ""}
                {b.min_age || b.fee_cents ? <span className="block text-[12px] font-normal text-sa-gray">{[b.min_age ? `Age ${b.min_age}+` : "", b.fee_cents ? `$${b.fee_cents / 100} fee` : ""].filter(Boolean).join(" · ")}</span> : null}
              </th>
              {periods.map((p) => {
                const here = d.schedule.offerings.filter((o) => o.badge_id === b.id && o.period_id === p.id);
                const prev = d.schedule.offerings.find((o) => o.badge_id === b.id && o.span === 2 && ix.sortOf(o) === p.sort - 1);
                return (
                  <td key={p.id} className="px-2 py-1.5">
                    {here.map((o) => (
                      <span key={o.id} className="block whitespace-nowrap font-semibold">
                        {o.days !== "all" ? `${DAYS_LABEL[o.days]} ` : o.span === 2 ? "2 periods " : "✓ "}
                        <span className="tabular-nums text-sa-blue">{count.get(o.id) ?? 0}</span>
                      </span>
                    ))}
                    {prev && !here.length ? <span className="text-sa-gray">↳</span> : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

let newKey = 0;
const SMALL = "h-10 rounded-[10px] border border-line bg-surface px-2 text-[15px] text-ink";

function ScheduleEditor({ d, start: init, onDone }: { d: BadgeData; start: { draft: ScheduleDraft; source: string; skipped: string[] }; onDone: () => void }) {
  const [periods, setPeriods] = useState(init.draft.periods);
  const [badges, setBadges] = useState<DraftBadge[]>(init.draft.badges);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const unsure = badges.filter((b) => b.unsure).length;
  const classes = badges.reduce((n, b) => n + b.cells.filter(Boolean).length, 0);

  const edit = (key: string, patch: Partial<DraftBadge>) => setBadges((bs) => bs.map((b) => (b.key === key ? { ...b, ...patch } : b)));
  const setCell = (key: string, i: number, v: CellValue) =>
    setBadges((bs) => bs.map((b) => {
      if (b.key !== key) return b;
      const cells = [...b.cells];
      cells[i] = v;
      if (v === "all2" && i + 1 < cells.length) cells[i + 1] = "";
      return { ...b, cells };
    }));
  const addPeriod = () => {
    setPeriods((ps) => [...ps, ""]);
    setBadges((bs) => bs.map((b) => ({ ...b, cells: [...b.cells, ""] })));
  };
  const removePeriod = (i: number) => {
    setPeriods((ps) => ps.filter((_, j) => j !== i));
    setBadges((bs) => bs.map((b) => ({ ...b, cells: b.cells.filter((_, j) => j !== i) })));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-sa-blue/10 px-4 py-3 text-[15px]">
        <strong className="text-[17px]">Check the schedule</strong>
        <p className="m-0 mt-1">
          {periods.length} class periods · {badges.length} badges · {classes} classes{unsure ? <> · <span className="font-bold text-full">{unsure} to double-check</span></> : null}.
          {" "}Compare it with the PDF, fix anything that&apos;s off, then save. Nothing is saved until you do.
        </p>
        {init.skipped.length ? <p className="m-0 mt-1 text-sa-gray">Left out (not sign-up badges): {init.skipped.join(", ")}</p> : null}
      </div>

      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
        <span className="text-[15px] font-bold">Class periods, in order</span>
        {periods.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-6 text-right text-[14px] text-sa-gray">{i + 1}</span>
            <input value={p} onChange={(e) => setPeriods((ps) => ps.map((x, j) => (j === i ? e.target.value : x)))} maxLength={40} aria-label={`Period ${i + 1} time`} placeholder="e.g. 9:00–9:50 AM" className={field + " h-11"} />
            <button type="button" onClick={() => removePeriod(i)} disabled={periods.length <= 1} aria-label={`Remove period ${i + 1}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue disabled:opacity-40">
              <Trash2 size={18} aria-hidden />
            </button>
          </div>
        ))}
        {periods.length < 12 ? <button type="button" onClick={addPeriod} className={btn.quiet + " self-start"}><Plus size={17} aria-hidden className="mr-1" /> Add a period</button> : null}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface [contain:paint]">
        <table className="w-full min-w-[900px] border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-line bg-soft text-left">
              <th className="sticky left-0 z-10 min-w-[180px] bg-soft px-2 py-2">Badge</th>
              <th className="px-1 py-2" title="Has prerequisites">★</th>
              <th className="px-1 py-2">Min age</th>
              <th className="px-1 py-2">Fee $</th>
              {periods.map((p, i) => <th key={i} className="min-w-[104px] px-1 py-2 text-sa-blue">{p || `Period ${i + 1}`}</th>)}
              <th className="min-w-[140px] px-1 py-2">Note</th>
              <th className="px-1 py-2"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {badges.map((b) => (
              <tr key={b.key} className={`border-b border-line/70 last:border-b-0 ${b.unsure ? "bg-full-bg" : ""}`}>
                <td className={`sticky left-0 z-10 px-2 py-1.5 ${b.unsure ? "bg-full-bg" : "bg-surface"}`}>
                  <input value={b.name} onChange={(e) => edit(b.key, { name: e.target.value })} maxLength={80} aria-label="Badge name" className={field + " h-10 text-[15px]"} />
                  {b.unsure ? (
                    <button type="button" onClick={() => edit(b.key, { unsure: false })} className="mt-1 text-[12.5px] font-bold text-full underline">Double-check · tap when it&apos;s right</button>
                  ) : null}
                </td>
                <td className="px-1 text-center">
                  <input type="checkbox" checked={b.prereq} onChange={(e) => edit(b.key, { prereq: e.target.checked })} aria-label={`${b.name} has prerequisites`} className="h-5 w-5" />
                </td>
                <td className="px-1">
                  <input value={b.min_age ?? ""} inputMode="numeric" onChange={(e) => { const n = parseInt(e.target.value, 10); edit(b.key, { min_age: n >= 5 && n <= 21 ? n : null }); }} aria-label={`${b.name} minimum age`} className={SMALL + " w-14"} />
                </td>
                <td className="px-1">
                  <input defaultValue={b.fee_cents ? String(b.fee_cents / 100) : ""} inputMode="decimal" onBlur={(e) => { const n = parseFloat(e.target.value); edit(b.key, { fee_cents: n > 0 && n <= 1000 ? Math.round(n * 100) : 0 }); }} aria-label={`${b.name} supply fee`} className={SMALL + " w-16"} />
                </td>
                {b.cells.map((c, i) => (
                  <td key={i} className="px-1">
                    {i > 0 && b.cells[i - 1] === "all2" ? (
                      <span className="block px-2 text-sa-gray">↳ continues</span>
                    ) : (
                      <select value={c} onChange={(e) => setCell(b.key, i, e.target.value as CellValue)} aria-label={`${b.name} at ${periods[i] || `period ${i + 1}`}`}
                        className={`h-10 w-full rounded-[10px] border border-line px-1 text-[14px] ${c ? "bg-sa-blue/10 font-bold text-sa-blue" : "bg-surface text-sa-gray"}`}>
                        {(Object.keys(CELL_LABEL) as CellValue[]).filter((v) => v !== "all2" || i < b.cells.length - 1).map((v) => <option key={v} value={v}>{CELL_LABEL[v]}</option>)}
                      </select>
                    )}
                  </td>
                ))}
                <td className="px-1">
                  <input value={b.note} onChange={(e) => edit(b.key, { note: e.target.value })} maxLength={120} aria-label={`${b.name} note`} placeholder="e.g. Weeks 1–3 only" className={field + " h-10 text-[14px]"} />
                </td>
                <td className="px-1">
                  <button type="button" onClick={() => setBadges((bs) => bs.filter((x) => x.key !== b.key))} aria-label={`Remove ${b.name}`} className="flex h-10 w-10 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue">
                    <Trash2 size={17} aria-hidden />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className={btn.secondary + " self-start"}
        onClick={() => setBadges((bs) => [...bs, { key: `n${++newKey}`, name: "", prereq: false, min_age: null, fee_cents: 0, note: "", cells: periods.map(() => "") }])}>
        <Plus size={18} aria-hidden /> Add a badge
      </button>
      <ErrorNote>{error}</ErrorNote>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onDone} className={btn.secondary}>Cancel</button>
        <button type="button" disabled={pending} className={btn.primary}
          onClick={() => start(async () => {
            setError("");
            const r = await saveCampSchedule(d.eventId, { periods, badges: badges.filter((b) => b.name.trim() || b.cells.some(Boolean)) }, init.source);
            if (!r.ok) return setError(r.error);
            onDone();
          })}>
          {pending ? "Saving…" : "Save schedule"}
        </button>
      </div>
    </div>
  );
}
