"use client";

import { useActionState, useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { ChevronRight, FileUp, Plus, Search } from "lucide-react";
import { importScouts, saveScout, setScoutActive } from "@/app/leader/actions";
import { SubmitButton } from "@/components/form";
import { Sheet } from "@/components/sheet";
import { Card, ErrorNote, btn, field, labelCls } from "@/components/ui";
import type { FormState } from "@/lib/validation";

type Scout = { id: string; first_name: string; last_name: string; patrol: string | null; active: boolean };

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const letterOf = (s: Scout) => (/^[a-z]/i.test(s.last_name) ? s.last_name[0].toUpperCase() : "#");

export function ScoutsList({ scouts }: { scouts: Scout[] }) {
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Scout | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const close = useCallback(() => setEditing(null), []);
  const closeImport = useCallback(() => setImporting(false), []);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return scouts.filter((s) => (showInactive || s.active) && (!t || `${s.first_name} ${s.last_name} ${s.patrol ?? ""}`.toLowerCase().includes(t)));
  }, [scouts, q, showInactive]);
  const groups = useMemo(() => {
    const m = new Map<string, Scout[]>();
    for (const s of shown) m.set(letterOf(s), [...(m.get(letterOf(s)) ?? []), s]);
    return [...m.entries()].sort(([a], [b]) => (a === "#" ? 1 : b === "#" ? -1 : a.localeCompare(b)));
  }, [shown]);
  const counts = useMemo(() => new Map(groups.map(([l, list]) => [l, list.length])), [groups]);
  const inactive = scouts.filter((s) => !s.active).length;
  const jump = (letter: string) => document.getElementById(`letter-${letter}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setEditing("new")} className={btn.primary + " h-12 text-[17px]"}><Plus size={20} aria-hidden /> Add scout</button>
        <button type="button" onClick={() => setImporting(true)} className={btn.secondary}><FileUp size={18} aria-hidden /> Import</button>
      </div>

      <div className="sticky top-[calc(68px+env(safe-area-inset-top))] z-20 -mx-1 flex flex-col gap-2 rounded-[18px] border border-white/70 bg-soft/95 dark:border-line p-2 shadow-[0_8px_24px_rgba(0,30,70,.10)] backdrop-blur-md">
        <label className="flex h-[48px] items-center gap-2.5 rounded-[14px] border border-line bg-surface px-3.5">
          <Search size={20} className="text-sa-gray" aria-hidden />
          <span className="sr-only">Search scouts</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search scouts" className="min-w-0 flex-1 bg-transparent text-[17px] outline-none" />
        </label>
        {groups.length > 1 ? (
          <nav aria-label="Jump to letter" className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-y-0.5">
            {ALPHABET.map((letter) => {
              const count = counts.get(letter) ?? 0;
              return (
                <button
                  key={letter}
                  type="button"
                  disabled={!count}
                  onClick={() => jump(letter)}
                  aria-label={count ? `${letter}: ${count} scout${count === 1 ? "" : "s"}` : `${letter}: none`}
                  className="flex h-8 items-center justify-center rounded-lg text-[15px] font-bold text-sa-blue enabled:active:bg-sa-blue enabled:active:text-white disabled:font-medium disabled:text-sa-pale"
                >
                  {letter}
                </button>
              );
            })}
          </nav>
        ) : null}
      </div>

      {groups.map(([letter, list]) => (
        <section key={letter} id={`letter-${letter}`} aria-label={`Last names starting with ${letter}`} className="scroll-mt-[calc(232px+env(safe-area-inset-top))]">
          <h3 className="m-0 mb-1.5 px-1 text-[15px] font-extrabold text-sa-blue">{letter}</h3>
          <Card className="grid grid-cols-1 overflow-hidden sm:grid-cols-2">
            {list.map((s) => (
              <button key={s.id} type="button" onClick={() => setEditing(s)} className="flex min-h-[54px] w-full items-center gap-3 border-b border-sa-blue/10 px-4 py-2 text-left sm:odd:border-r">
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[17px] ${s.active ? "" : "text-sa-gray line-through"}`}>
                    {s.first_name} <strong className="font-bold">{s.last_name}</strong>
                  </span>
                  {s.patrol ? <span className="block text-[14px] text-sa-gray">{s.patrol} Patrol</span> : null}
                </span>
                {!s.active ? <span className="text-[13px] font-semibold text-sa-gray">Inactive</span> : null}
                <ChevronRight size={18} className="shrink-0 text-sa-pale" aria-hidden />
              </button>
            ))}
          </Card>
        </section>
      ))}
      {shown.length === 0 ? (
        <Card className="p-5 text-center text-[16px] text-sa-gray">{scouts.length ? "No matches." : "No scouts yet. Import the Scoutbook roster, or add them one at a time."}</Card>
      ) : null}
      {inactive ? (
        <button type="button" onClick={() => setShowInactive((v) => !v)} className={btn.quiet}>
          {showInactive ? "Hide" : "Show"} {inactive} inactive scout{inactive === 1 ? "" : "s"}
        </button>
      ) : null}
      <ScoutSheet key={editing === "new" ? "new" : editing?.id ?? "none"} scout={editing} onClose={close} />
      <ImportSheet open={importing} onClose={closeImport} />
    </>
  );
}

function ScoutSheet({ scout, onClose }: { scout: Scout | "new" | null; onClose: () => void }) {
  const [state, action] = useActionState(saveScout, {});
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);
  if (!scout) return null;
  const s = scout === "new" ? null : scout;
  return (
    <Sheet open onClose={onClose} title={s ? `${s.first_name} ${s.last_name}` : "Add a scout"}>
      <form action={action} className="flex flex-col gap-3">
        {s ? <input type="hidden" name="id" value={s.id} /> : null}
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>First name<input name="first_name" required maxLength={60} defaultValue={s?.first_name} className={field} /></label>
          <label className={labelCls}>Last name<input name="last_name" required maxLength={60} defaultValue={s?.last_name} className={field} /></label>
        </div>
        <label className={labelCls}>Patrol (optional)<input name="patrol" maxLength={40} defaultValue={s?.patrol ?? ""} className={field} /></label>
        <ErrorNote>{state.error || error}</ErrorNote>
        <SubmitButton>{s ? "Save" : "Add scout"}</SubmitButton>
      </form>
      {s ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => { const r = await setScoutActive(s.id, !s.active); if (r.ok) onClose(); else setError(r.error); })}
          className={btn.quiet + (s.active ? " text-sa-red" : "")}
        >
          {s.active ? "Mark inactive (aged out or left the troop)" : "Make active again"}
        </button>
      ) : null}
    </Sheet>
  );
}

function ImportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [fileName, setFileName] = useState("");
  // The form clears itself after a save, so clear the chosen file's name with it.
  const [state, action] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await importScouts(prev, fd);
    if (result.ok) setFileName("");
    return result;
  }, {});
  return (
    <Sheet open={open} onClose={onClose} title="Import scouts">
      <form action={action} className="flex flex-col gap-3">
        <p className="m-0 text-[15px] text-sa-gray">
          <strong>From Scoutbook:</strong> export the scouts list (or the Unit Roster Lite report) as CSV, then choose the file here. A file with full last names fills in names that are only an initial. Leaders are imported on the Leaders tab.
        </p>
        <label className={btn.secondary + " cursor-pointer"}>
          <FileUp size={18} aria-hidden /> {fileName || "Choose scouts file (.csv)"}
          <input type="file" name="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
        </label>
        {fileName ? (
          <label className="flex items-start gap-2.5 text-[15px]">
            <input type="checkbox" name="retire_missing" className="mt-1 size-5 accent-sa-blue" />
            <span>Mark scouts who aren&apos;t in this roster as <strong>inactive</strong> (aged out or left)</span>
          </label>
        ) : (
          <>
            <p className="m-0 text-[15px] text-sa-gray">
              <strong>Or paste a list:</strong> one scout per line, <strong>First, Last, Patrol</strong>.
            </p>
            <textarea name="rows" rows={6} placeholder={"Alex, Rivera, Eagle\nSam, Chen, Hawk"} className={field.replace("h-[52px]", "min-h-[150px] py-3") + " font-mono text-[15px]"} />
          </>
        )}
        <p className="m-0 text-[14px] text-sa-gray">Scouts already on the list are skipped, so it&apos;s safe to import again.</p>
        <ErrorNote>{state.error}</ErrorNote>
        {state.ok ? <p role="status" className="m-0 rounded-xl bg-ok-bg px-3 py-2 text-[15px] font-semibold text-ok">{state.message}</p> : null}
        <SubmitButton pendingText="Importing…">Import scouts</SubmitButton>
      </form>
    </Sheet>
  );
}
