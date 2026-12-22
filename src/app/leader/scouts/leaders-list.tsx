"use client";

import { useActionState, useCallback, useMemo, useState } from "react";
import { FileUp, Mail, MessageSquare, Phone, Search } from "lucide-react";
import { importLeaders } from "@/app/leader/actions";
import { SubmitButton } from "@/components/form";
import { Sheet } from "@/components/sheet";
import type { FormState } from "@/lib/validation";
import { CopyButton } from "@/components/copy-button";
import { Card, ErrorNote, btn } from "@/components/ui";

export type Leader = {
  key: string;
  first_name: string;
  last_name: string;
  positions: string | null;
  phone: string | null;
  email: string | null;
  account: "active" | "pending" | "disabled" | "none";
  admin: boolean;
  notOnRoster?: boolean;
};

const STATUS: Record<Leader["account"], { label: string; cls: string }> = {
  active: { label: "On the site", cls: "border-ok/30 bg-ok-bg text-ok" },
  pending: { label: "Waiting for approval", cls: "border-pending-border bg-pending-bg text-pending" },
  disabled: { label: "Account turned off", cls: "border-line bg-white text-sa-gray" },
  none: { label: "Not signed up yet", cls: "border-line bg-white text-sa-gray" },
};

const telHref = (p: string) => p.replace(/[^\d+]/g, "");

export function LeadersList({ leaders, registerUrl }: { leaders: Leader[]; registerUrl: string }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? leaders.filter((l) => `${l.first_name} ${l.last_name} ${l.positions ?? ""}`.toLowerCase().includes(t)) : leaders;
  }, [leaders, q]);
  const onSite = leaders.filter((l) => l.account === "active").length;
  const [importing, setImporting] = useState(false);
  const closeImport = useCallback(() => setImporting(false), []);

  return (
    <>
      <Card className="flex flex-col gap-3 p-4">
        <p className="m-0 text-[16px]">
          <strong>{onSite} of {leaders.length}</strong> leaders use the site. Send the others the sign-up link; an admin approves each one.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <CopyButton value={registerUrl} label="Copy sign-up link" />
          <button type="button" onClick={() => setImporting(true)} className={btn.secondary}><FileUp size={18} aria-hidden /> Import</button>
        </div>
      </Card>
      <LeaderImportSheet open={importing} onClose={closeImport} />

      <label className="flex h-[52px] items-center gap-2.5 rounded-[14px] border border-line bg-white px-3.5">
        <Search size={20} className="text-sa-gray" aria-hidden />
        <span className="sr-only">Search leaders</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search leaders" className="min-w-0 flex-1 bg-transparent text-[17px] outline-none" />
      </label>

      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
        {shown.map((l) => {
          const st = STATUS[l.account];
          return (
            <li key={l.key} className="glass shadow-float flex flex-col gap-2.5 rounded-[20px] p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[18px] font-bold leading-tight">
                    {l.first_name} <span className="text-sa-blue">{l.last_name}</span>
                  </div>
                  {l.positions ? <div className="mt-0.5 text-[14px] leading-snug text-sa-gray">{l.positions}</div> : null}
                  {l.notOnRoster ? <div className="mt-0.5 text-[14px] text-sa-gray">Not on the Scoutbook roster</div> : null}
                </div>
                {l.admin ? <span className="shrink-0 rounded-full bg-sa-blue px-2.5 py-0.5 text-[12px] font-bold text-white">Admin</span> : null}
              </div>
              <span className={`self-start rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${st.cls}`}>{st.label}</span>
              {l.phone || l.email ? (
                <div className="flex gap-2">
                  {l.phone ? (
                    <>
                      <a href={`tel:${telHref(l.phone)}`} className={btn.secondary + " h-11 flex-1 px-2 text-[15px]"} aria-label={`Call ${l.first_name} ${l.last_name}`}><Phone size={17} aria-hidden /> Call</a>
                      <a href={`sms:${telHref(l.phone)}`} className={btn.secondary + " h-11 flex-1 px-2 text-[15px]"} aria-label={`Text ${l.first_name} ${l.last_name}`}><MessageSquare size={17} aria-hidden /> Text</a>
                    </>
                  ) : null}
                  {l.email ? (
                    <a href={`mailto:${l.email}`} className={btn.secondary + " h-11 flex-1 px-2 text-[15px]"} aria-label={`Email ${l.first_name} ${l.last_name}`}><Mail size={17} aria-hidden /> Email</a>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {leaders.length === 0 ? (
        <Card className="p-5 text-[16px] text-sa-gray">No leaders yet. Tap <strong>Import</strong> above and choose Scoutbook&apos;s adults list.</Card>
      ) : shown.length === 0 ? (
        <p className="m-0 text-center text-[16px] text-sa-gray">No matches.</p>
      ) : null}
    </>
  );
}

function LeaderImportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [fileName, setFileName] = useState("");
  // The form clears itself after a save, so clear the chosen file's name with it.
  const [state, action] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await importLeaders(prev, fd);
    if (result.ok) setFileName("");
    return result;
  }, {});
  return (
    <Sheet open={open} onClose={onClose} title="Import leaders">
      <form action={action} className="flex flex-col gap-3">
        <p className="m-0 text-[15px] text-sa-gray">
          <strong>From Scoutbook:</strong> export the adults list (or the Unit Roster Lite report) as CSV, then choose the file here.
          Adults whose only position is <strong>Parent</strong> are left out. Addresses are never read.
        </p>
        <label className={btn.secondary + " cursor-pointer"}>
          <FileUp size={18} aria-hidden /> {fileName || "Choose adults file (.csv)"}
          <input type="file" name="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
        </label>
        <p className="m-0 text-[14px] text-sa-gray">The leader list will match the file. Phones and emails already saved are kept if the file has none.</p>
        <ErrorNote>{state.error}</ErrorNote>
        {state.ok ? <p role="status" className="m-0 rounded-xl bg-ok-bg px-3 py-2 text-[15px] font-semibold text-ok">{state.message}</p> : null}
        <SubmitButton pendingText="Importing…">Import leaders</SubmitButton>
      </form>
    </Sheet>
  );
}
