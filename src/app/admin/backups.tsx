"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Download, Send } from "lucide-react";
import { backupNow } from "./actions";
import { ErrorNote, btn } from "@/components/ui";

type Log = { id: number; ran_at: string; kind: string; ok: boolean; message: string | null };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function Backups({ log, now }: { log: Log[]; now: number }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const awake = log.find((l) => l.kind === "keepalive");
  const backup = log.find((l) => l.kind !== "keepalive");
  const stale = (l?: Log, days = 2) => !l || now - new Date(l.ran_at).getTime() > days * 86400000;

  return (
    <div className="flex flex-col gap-3">
      <h1 className="m-0 text-[24px] font-extrabold">Backups</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        <Status ok={!!awake?.ok && !stale(awake)} title="Site is awake" detail={awake ? `Last check ${when(awake.ran_at)}` : "No check yet. The daily job runs once Vercel is set up."} />
        <Status ok={!!backup?.ok && !stale(backup, 8)} title="Backups sent" detail={backup ? `${backup.ok ? "Sent" : "Failed"} ${when(backup.ran_at)}${backup.ok ? "" : ` — ${backup.message}`}` : "No backup yet. They go out every Sunday, and on any day something changed."} />
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => { setError(""); setDone(""); const r = await backupNow(); if (r.ok) setDone(r.message); else setError(r.error); })}
        className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-night text-[18px] font-bold text-white disabled:opacity-60"
      >
        <Send size={20} aria-hidden /> {pending ? "Sending…" : "Send a backup now"}
      </button>
      {done ? <p role="status" className="m-0 font-semibold text-ok">✓ {done}</p> : null}
      <ErrorNote>{error}</ErrorNote>
      <a href="/admin/export" className={btn.secondary}><Download size={18} aria-hidden /> Download everything</a>

      <div className="glass shadow-float overflow-hidden rounded-[20px]">
        {log.map((l) => (
          <div key={l.id} className="flex items-center gap-3 border-b border-sa-blue/10 px-4 py-2.5 text-[15px] last:border-b-0">
            {l.ok ? <CheckCircle2 size={18} className="shrink-0 text-ok" aria-label="OK" /> : <AlertTriangle size={18} className="shrink-0 text-sa-red" aria-label="Failed" />}
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{l.kind === "keepalive" ? "Daily check" : l.kind === "weekly" ? "Weekly backup" : l.kind === "daily" ? "Daily backup (changes)" : "Backup (by hand)"}</span>
              <span className="block truncate text-[13px] text-sa-gray">{when(l.ran_at)} · {l.message}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Status({ ok, title, detail }: { ok: boolean; title: string; detail: string }) {
  return (
    <div className={`flex items-start gap-3 rounded-[20px] border p-4 ${ok ? "border-ok-border bg-ok-bg" : "border-pending-border bg-pending-bg"}`}>
      {ok ? <CheckCircle2 size={26} className="shrink-0 text-ok" aria-hidden /> : <AlertTriangle size={26} className="shrink-0 text-pending" aria-hidden />}
      <div>
        <div className="text-[17px] font-bold">{title}</div>
        <div className="text-[14px] text-sa-gray">{detail}</div>
      </div>
    </div>
  );
}
