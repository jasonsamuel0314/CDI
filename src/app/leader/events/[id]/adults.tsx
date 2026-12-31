"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Check, Phone } from "lucide-react";
import { saveLeaderParts, saveMyParts } from "@/app/leader/actions";
import { Card, ErrorNote, btn, field, labelCls } from "@/components/ui";

type Part = { id: string; label: string };
type Adult = { accountId: string; name: string; phone: string | null; partIds: string[]; fromLink?: boolean };

type Leader = { id: string; name: string };

export function Adults({ eventId, parts, adults, meId, grid = false, leaders }: { eventId: string; parts: Part[]; adults: Adult[]; meId: string; grid?: boolean; leaders?: Leader[] }) {
  const mine = adults.find((a) => a.accountId === meId);
  const [picked, setPicked] = useState<Set<string>>(new Set(mine?.partIds ?? []));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const all = parts.length > 0 && parts.every((p) => picked.has(p.id));
  const dirty = JSON.stringify([...picked].sort()) !== JSON.stringify([...(mine?.partIds ?? [])].sort());

  const toggle = (id: string) => {
    setSaved(false);
    setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const save = () =>
    start(async () => {
      setError("");
      const res = await saveMyParts(eventId, [...picked]);
      if (!res.ok) setError(res.error);
      else setSaved(true);
    });

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-col gap-3 p-4">
        <div>
          <div className="text-[18px] font-bold">Are you going?</div>
          <div className="text-[15px] text-sa-gray">Tap the parts of the trip you can be there for.</div>
        </div>
        {parts.length > 1 ? (
          <button type="button" aria-pressed={all} onClick={() => { setSaved(false); setPicked(all ? new Set() : new Set(parts.map((p) => p.id))); }}
            className={`h-12 rounded-2xl border-2 text-[17px] font-semibold transition ${all ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface text-sa-blue"}`}>
            {all ? "✓ The whole trip" : "The whole trip"}
          </button>
        ) : null}
        {grid ? <DayNightPicker parts={parts} picked={picked} toggle={toggle} /> : (
        <div className="grid grid-cols-2 gap-2">
          {parts.map((p) => {
            const on = picked.has(p.id);
            return (
              <button key={p.id} type="button" aria-pressed={on} onClick={() => toggle(p.id)}
                className={`flex min-h-[54px] items-center gap-2 rounded-2xl border-2 px-3 text-left text-[16px] font-semibold transition ${on ? "border-sa-blue bg-sa-blue/[.07] text-sa-blue" : "border-line bg-surface"}`}>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${on ? "border-sa-blue bg-sa-blue text-white" : "border-line"}`}>
                  {on ? <Check size={16} strokeWidth={3} aria-hidden /> : null}
                </span>
                {p.label}
              </button>
            );
          })}
        </div>
        )}
        <ErrorNote>{error}</ErrorNote>
        <button type="button" disabled={pending || !dirty} onClick={save} className={btn.primary}>
          {pending ? "Saving…" : saved && !dirty ? "Saved ✓" : picked.size === 0 && mine ? "I'm not going" : "Save"}
        </button>
      </Card>

      {grid ? <DayNightCoverage parts={parts} adults={adults} /> : (
      <Card className="overflow-hidden">
        <div className="border-b border-sa-blue/10 px-4 py-3 text-[16px] font-bold">Who&apos;s covering each part</div>
        {parts.map((p) => {
          const here = adults.filter((a) => a.partIds.includes(p.id));
          const short = here.length < 2;
          return (
            <div key={p.id} className="flex items-start gap-3 border-b border-sa-blue/10 px-4 py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold">{p.label}</div>
                <div className="text-[15px] text-sa-gray">{here.length ? here.map((a) => a.name).join(", ") : "Nobody yet"}</div>
              </div>
              {short ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-pending-border bg-pending-bg px-2.5 py-1 text-[13px] font-semibold text-pending">
                  <AlertTriangle size={14} aria-hidden /> Need {2 - here.length} more
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ok-border bg-ok-bg px-2.5 py-1 text-[13px] font-semibold text-ok">
                  <Check size={14} aria-hidden /> {here.length} adults
                </span>
              )}
            </div>
          );
        })}
      </Card>
      )}
      <p className="m-0 px-1 text-[14px] text-sa-gray">Two registered adults are needed at all times (two-deep leadership).</p>

      {leaders && leaders.some((l) => l.id !== meId) ? (
        <EditForLeader eventId={eventId} parts={parts} adults={adults} leaders={leaders.filter((l) => l.id !== meId)} grid={grid} />
      ) : null}

      {adults.length ? (
        <Card className="overflow-hidden">
          {adults.map((a) => (
            <div key={a.accountId} className="flex items-center gap-3 border-b border-sa-blue/10 px-4 py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold">{a.name}</div>
                <div className="text-[14px] text-sa-gray">
                  {a.partIds.length === parts.length ? "Whole trip" : parts.filter((p) => a.partIds.includes(p.id)).map((p) => p.label).join(" · ")}
                  {a.fromLink ? " · Added from the sign-up link" : ""}
                </div>
              </div>
              {a.phone ? (
                <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call ${a.name}`} className="flex h-11 w-11 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue">
                  <Phone size={18} aria-hidden />
                </a>
              ) : null}
            </div>
          ))}
        </Card>
      ) : null}
    </div>
  );
}

type Day = { date: string; day?: Part; night?: Part };

/** Camp parts are labelled "Sun 7/26 day" and "Sun 7/26 night"; group them by date. */
function byDay(parts: Part[]): Day[] {
  const days: Day[] = [];
  for (const p of parts) {
    const m = /^(.*) (day|night)$/.exec(p.label);
    const date = m ? m[1] : p.label;
    let d = days.find((x) => x.date === date);
    if (!d) days.push((d = { date }));
    if (m?.[2] === "night") d.night = p;
    else d.day = p;
  }
  return days;
}

function Toggle({ part, on, onClick, label }: { part?: Part; on: boolean; onClick: () => void; label: string }) {
  if (!part) return <span className="text-center text-[14px] text-sa-pale">—</span>;
  return (
    <button type="button" aria-pressed={on} aria-label={`${part.label}`} onClick={onClick}
      className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border-2 text-[16px] font-semibold transition ${on ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface text-sa-gray"}`}>
      {on ? <Check size={16} strokeWidth={3} aria-hidden /> : null}{label}
    </button>
  );
}

function DayNightPicker({ parts, picked, toggle }: { parts: Part[]; picked: Set<string>; toggle: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-[1fr_88px_88px] gap-2 px-1 text-[13px] font-semibold text-sa-gray">
        <span>Date</span><span className="text-center">Day</span><span className="text-center">Night</span>
      </div>
      {byDay(parts).map((d) => (
        <div key={d.date} className="grid grid-cols-[1fr_88px_88px] items-center gap-2">
          <span className="text-[16px] font-semibold">{d.date}</span>
          <Toggle part={d.day} on={!!d.day && picked.has(d.day.id)} onClick={() => d.day && toggle(d.day.id)} label="Day" />
          <Toggle part={d.night} on={!!d.night && picked.has(d.night.id)} onClick={() => d.night && toggle(d.night.id)} label="Night" />
        </div>
      ))}
    </div>
  );
}

function DayNightCoverage({ parts, adults }: { parts: Part[]; adults: Adult[] }) {
  const who = (p?: Part) => (p ? adults.filter((a) => a.partIds.includes(p.id)) : []);
  const days = byDay(parts);
  const shortNights = days.filter((d) => d.night && who(d.night).length < 2).length;
  const cell = (p: Part | undefined, night: boolean) => {
    if (!p) return <td className="px-2 py-2.5 text-center text-sa-pale">—</td>;
    const list = who(p);
    const short = night && list.length < 2;
    return (
      <td className={`px-2 py-2.5 align-top ${short ? "bg-sa-red/10" : ""}`}>
        <div className={`text-[16px] font-bold tabular-nums ${short ? "text-sa-red" : list.length ? "text-ok" : "text-sa-gray"}`}>
          {list.length}{short ? <AlertTriangle size={14} className="ml-1 inline" aria-label="needs more adults" /> : null}
        </div>
        <div className="text-[13px] leading-snug text-sa-gray">{list.map((a) => a.name.split(" ")[0]).join(", ")}</div>
      </td>
    );
  };
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-sa-blue/10 px-4 py-3">
        <span className="text-[16px] font-bold">Leaders at camp</span>
        {shortNights ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-sa-red/30 bg-sa-red/10 px-2.5 py-1 text-[13px] font-semibold text-sa-red">
            <AlertTriangle size={14} aria-hidden /> {shortNights} night{shortNights === 1 ? "" : "s"} under 2 adults
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-ok-border bg-ok-bg px-2.5 py-1 text-[13px] font-semibold text-ok">
            <Check size={14} aria-hidden /> Every night covered
          </span>
        )}
      </div>
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-sa-blue/10 text-[13px] text-sa-gray">
            <th className="px-4 py-2 font-semibold">Date</th><th className="px-2 py-2 font-semibold">Day</th><th className="px-2 py-2 font-semibold">Night</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date} className="border-b border-sa-blue/10 last:border-b-0">
              <td className="px-4 py-2.5 align-top text-[15px] font-semibold">{d.date}</td>
              {cell(d.day, false)}
              {cell(d.night, true)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** Admins only: set the days (or trip parts) for another leader, e.g. one who asked by text. */
function EditForLeader({ eventId, parts, adults, leaders, grid }: { eventId: string; parts: Part[]; adults: Adult[]; leaders: Leader[]; grid: boolean }) {
  const [who, setWho] = useState("");
  const saved0 = adults.find((a) => a.accountId === who)?.partIds ?? [];
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify([...picked].sort()) !== JSON.stringify([...saved0].sort());
  const name = leaders.find((l) => l.id === who)?.name ?? "";

  const choose = (id: string) => {
    setWho(id);
    setError("");
    setDone(false);
    setPicked(new Set(adults.find((a) => a.accountId === id)?.partIds ?? []));
  };
  const toggle = (id: string) => {
    setDone(false);
    setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const save = () =>
    start(async () => {
      setError("");
      const res = await saveLeaderParts(eventId, who, [...picked]);
      if (!res.ok) setError(res.error);
      else setDone(true);
    });

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div>
        <div className="text-[18px] font-bold">Change another leader&apos;s {grid ? "days" : "parts"}</div>
        <div className="text-[15px] text-sa-gray">Admins only. For a leader who asked you to sign them up.</div>
      </div>
      <label className={labelCls}>
        Leader
        <select value={who} onChange={(e) => choose(e.target.value)} className={field}>
          <option value="">Choose a leader…</option>
          {leaders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      {who ? (
        <>
          {grid ? <DayNightPicker parts={parts} picked={picked} toggle={toggle} /> : (
            <div className="grid grid-cols-2 gap-2">
              {parts.map((p) => (
                <button key={p.id} type="button" aria-pressed={picked.has(p.id)} onClick={() => toggle(p.id)}
                  className={`min-h-[54px] rounded-2xl border-2 px-3 text-left text-[16px] font-semibold ${picked.has(p.id) ? "border-sa-blue bg-sa-blue/[.07] text-sa-blue" : "border-line bg-surface"}`}>
                  {picked.has(p.id) ? "✓ " : ""}{p.label}
                </button>
              ))}
            </div>
          )}
          <ErrorNote>{error}</ErrorNote>
          <button type="button" disabled={pending || !dirty} onClick={save} className={btn.primary}>
            {pending ? "Saving…" : done && !dirty ? "Saved ✓" : picked.size === 0 && saved0.length ? `${name} isn't going` : `Save for ${name}`}
          </button>
        </>
      ) : null}
    </Card>
  );
}
