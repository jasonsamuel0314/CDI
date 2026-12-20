"use client";

import { useActionState, useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { ChevronRight, ClipboardPaste, Plus, Search } from "lucide-react";
import { importScouts, saveScout, setScoutActive } from "@/app/leader/actions";
import { SubmitButton } from "@/components/form";
import { Sheet } from "@/components/sheet";
import { Card, ErrorNote, btn, field, labelCls } from "@/components/ui";

type Scout = { id: string; first_name: string; last_name: string; patrol: string | null; active: boolean };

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
  const inactive = scouts.filter((s) => !s.active).length;

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setEditing("new")} className={btn.primary + " h-12 text-[17px]"}><Plus size={20} aria-hidden /> Add scout</button>
        <button type="button" onClick={() => setImporting(true)} className={btn.secondary}><ClipboardPaste size={18} aria-hidden /> Paste a list</button>
      </div>
      <label className="flex h-[52px] items-center gap-2.5 rounded-[14px] border border-line bg-white px-3.5">
        <Search size={20} className="text-sa-gray" aria-hidden />
        <span className="sr-only">Search scouts</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="min-w-0 flex-1 bg-transparent text-[17px] outline-none" />
      </label>
      <Card className="overflow-hidden">
        {shown.map((s) => (
          <button key={s.id} type="button" onClick={() => setEditing(s)} className="flex min-h-[58px] w-full items-center gap-3 border-b border-sa-blue/10 px-4 py-2.5 text-left last:border-b-0">
            <span className="min-w-0 flex-1">
              <span className={`block text-[17px] font-semibold ${s.active ? "" : "text-sa-gray line-through"}`}>{s.first_name} {s.last_name}</span>
              {s.patrol ? <span className="block text-[14px] text-sa-gray">{s.patrol} Patrol</span> : null}
            </span>
            {!s.active ? <span className="text-[13px] font-semibold text-sa-gray">Inactive</span> : null}
            <ChevronRight size={20} className="text-sa-pale" aria-hidden />
          </button>
        ))}
        {shown.length === 0 ? <p className="m-0 p-5 text-center text-[16px] text-sa-gray">{scouts.length ? "No matches." : "No scouts yet. Add them one at a time, or paste a list."}</p> : null}
      </Card>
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
  const [state, action] = useActionState(importScouts, {});
  return (
    <Sheet open={open} onClose={onClose} title="Paste a list of scouts">
      <p className="m-0 text-[15px] text-sa-gray">
        One scout per line: <strong>First, Last, Patrol</strong>. You can copy the columns straight from a spreadsheet or a Scoutbook roster export. Names already on the list are skipped.
      </p>
      <form action={action} className="flex flex-col gap-3">
        <textarea name="rows" rows={8} placeholder={"Alex, Rivera, Eagle\nSam, Chen, Hawk"} className={field.replace("h-[52px]", "min-h-[180px] py-3") + " font-mono text-[15px]"} />
        <ErrorNote>{state.error}</ErrorNote>
        {state.ok ? <p role="status" className="m-0 rounded-xl bg-ok-bg px-3 py-2 text-[15px] font-semibold text-ok">{state.message}</p> : null}
        <SubmitButton pendingText="Adding…">Add scouts</SubmitButton>
      </form>
    </Sheet>
  );
}
