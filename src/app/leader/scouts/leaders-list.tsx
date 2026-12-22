"use client";

import { useMemo, useState } from "react";
import { Mail, MessageSquare, Phone, Search } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Card, btn } from "@/components/ui";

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

  return (
    <>
      <Card className="flex flex-col gap-3 p-4">
        <p className="m-0 text-[16px]">
          <strong>{onSite} of {leaders.length}</strong> leaders use the site. Send the others the sign-up link; an admin approves each one.
        </p>
        <CopyButton value={registerUrl} label="Copy sign-up link" />
      </Card>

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
        <Card className="p-5 text-[16px] text-sa-gray">No leaders yet. On the Scouts tab, tap <strong>Import</strong> and choose the Scoutbook roster file: its leader list comes in too.</Card>
      ) : shown.length === 0 ? (
        <p className="m-0 text-center text-[16px] text-sa-gray">No matches.</p>
      ) : null}
    </>
  );
}
