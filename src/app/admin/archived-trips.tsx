"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { Download, Trash2 } from "lucide-react";
import { deleteArchivedEvents } from "./actions";
import { Sheet } from "@/components/sheet";
import { ErrorNote, btn, field, labelCls } from "@/components/ui";
import { compactRange } from "@/lib/format";

type Trip = { id: string; title: string; starts_on: string; ends_on: string; going: number; unpaid: number };

export function ArchivedTrips({ trips }: { trips: Trip[] }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [pending, start] = useTransition();
  const close = useCallback(() => { setConfirming(false); setTyped(""); }, []);

  const inRange = useMemo(() => trips.filter((t) => (!from || t.starts_on >= from) && (!to || t.starts_on <= to)), [trips, from, to]);
  const chosen = trips.filter((t) => picked.has(t.id));
  const unpaid = chosen.reduce((n, t) => n + t.unpaid, 0);
  const toggle = (id: string) => setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="flex flex-col gap-3 pb-24">
      <h1 className="m-0 text-[24px] font-extrabold">Old trips</h1>
      <p className="m-0 text-[15px] text-sa-gray">Archived trips keep their roster and payments until you delete them. Deleting can&apos;t be undone.</p>
      {done ? <p role="status" className="m-0 rounded-xl bg-ok-bg px-3 py-2 font-semibold text-ok">{done}</p> : null}

      <div className="glass shadow-float flex flex-col gap-3 rounded-[20px] p-4">
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
          <label className={labelCls}>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
        </div>
        {(from || to) && inRange.length ? (
          <button type="button" onClick={() => setPicked(new Set(inRange.map((t) => t.id)))} className={btn.secondary}>
            Select the {inRange.length} trip{inRange.length === 1 ? "" : "s"} in this range
          </button>
        ) : null}
      </div>

      <div className="glass shadow-float overflow-hidden rounded-[20px]">
        {inRange.map((t) => (
          <label key={t.id} className={`flex min-h-[60px] cursor-pointer items-center gap-3 border-b border-sa-blue/10 px-4 py-2.5 last:border-b-0 ${picked.has(t.id) ? "bg-sa-red/[.06]" : ""}`}>
            <input type="checkbox" checked={picked.has(t.id)} onChange={() => toggle(t.id)} className="h-6 w-6 accent-sa-red" />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold">{t.title}</span>
              <span className="block text-[14px] text-sa-gray">
                {compactRange(t.starts_on, t.ends_on)} · {t.going} scouts{t.unpaid ? <strong className="text-sa-red"> · {t.unpaid} not paid</strong> : null}
              </span>
            </span>
          </label>
        ))}
        {inRange.length === 0 ? <p className="m-0 p-5 text-center text-sa-gray">No archived trips{from || to ? " in this range" : ""}.</p> : null}
      </div>

      <a href="/admin/export" className={btn.secondary}><Download size={18} aria-hidden /> Download everything (backup file)</a>
      <ErrorNote>{error}</ErrorNote>

      {chosen.length ? (
        <div className="anim-sheet-up fixed inset-x-0 bottom-0 z-30 bg-surface/90 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_30px_rgba(0,0,0,.12)] backdrop-blur">
          <div className="mx-auto flex max-w-[760px] gap-2">
            <button type="button" onClick={() => setPicked(new Set())} className={btn.secondary}>Clear</button>
            <button type="button" onClick={() => setConfirming(true)} className={btn.danger + " flex-1"}>
              <Trash2 size={20} aria-hidden /> Delete {chosen.length} trip{chosen.length === 1 ? "" : "s"}
            </button>
          </div>
        </div>
      ) : null}

      <Sheet open={confirming} onClose={close} title={`Delete ${chosen.length} trip${chosen.length === 1 ? "" : "s"}?`}>
        <p className="m-0 text-[16px]">This permanently removes the roster, payments and adult sign-ups for:</p>
        <ul className="m-0 max-h-40 list-disc overflow-y-auto pl-5 text-[15px]">
          {chosen.map((t) => <li key={t.id}>{t.title} ({compactRange(t.starts_on, t.ends_on)})</li>)}
        </ul>
        {unpaid ? (
          <p className="m-0 rounded-xl border border-pending-border bg-pending-bg px-3 py-2 text-[15px] font-semibold text-pending">
            {unpaid} scout{unpaid === 1 ? " hasn't" : "s haven't"} been marked paid. Their records go too.
          </p>
        ) : null}
        <a href={`/admin/export?ids=${chosen.map((t) => t.id).join(",")}`} className={btn.secondary}><Download size={18} aria-hidden /> Download a copy first</a>
        <label className={labelCls}>
          Type DELETE to confirm
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" className={field} />
        </label>
        <button
          type="button"
          disabled={typed.trim() !== "DELETE" || pending}
          onClick={() =>
            start(async () => {
              setError("");
              const r = await deleteArchivedEvents(chosen.map((t) => t.id), typed);
              close();
              if (!r.ok) return setError(r.error);
              setPicked(new Set());
              setDone(`Deleted ${r.deleted} trip${r.deleted === 1 ? "" : "s"}.`);
            })
          }
          className={btn.danger}
        >
          {pending ? "Deleting…" : `Delete forever`}
        </button>
      </Sheet>
    </div>
  );
}
