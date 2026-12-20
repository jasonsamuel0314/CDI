"use client";

import { useCallback, useState, useTransition } from "react";
import { KeyRound, Mail, UserCheck, UserX } from "lucide-react";
import { declineAccount, emailResetLink, makeResetLink, setAccount } from "./actions";
import { CopyButton } from "@/components/copy-button";
import { Sheet } from "@/components/sheet";
import { ErrorNote, btn } from "@/components/ui";

export type AccountRow = {
  id: string; name: string; email: string; phone: string | null; member_id: string | null;
  role: "leader" | "admin"; status: "pending" | "active" | "disabled"; created_at: string;
};

export function People({ accounts, meId }: { accounts: AccountRow[]; meId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [open, setOpen] = useState<AccountRow | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError("");
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Try again.");
    });

  const waiting = accounts.filter((a) => a.status === "pending");
  const rest = accounts.filter((a) => a.status !== "pending");

  return (
    <div className="flex flex-col gap-3">
      <h1 className="m-0 text-[24px] font-extrabold">People</h1>
      <ErrorNote>{error}</ErrorNote>
      {waiting.length ? <h2 className="m-0 text-[18px] font-bold text-pending">Waiting for approval ({waiting.length})</h2> : null}
      {waiting.map((a) => (
        <div key={a.id} className="flex flex-col gap-3 rounded-[20px] border border-pending-border bg-pending-bg p-4">
          <div>
            <div className="text-[18px] font-bold">{a.name}</div>
            <div className="text-[15px] text-sa-gray">{a.email}{a.phone ? ` · ${a.phone}` : ""}</div>
            <div className="text-[15px]">Member ID: <strong>{a.member_id ?? "—"}</strong></div>
            <div className="mt-1 text-[13px] text-sa-gray">Check the ID against the troop roster in Scoutbook before approving.</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={pending} onClick={() => window.confirm(`Decline ${a.name}? Their sign-in is removed.`) && run(() => declineAccount(a.id))} className={btn.secondary}>
              <UserX size={18} aria-hidden /> Decline
            </button>
            <button type="button" disabled={pending} onClick={() => run(() => setAccount(a.id, { status: "active" }))} className={btn.ok}>
              <UserCheck size={18} aria-hidden /> Approve
            </button>
          </div>
        </div>
      ))}

      <div className="glass shadow-float overflow-hidden rounded-[20px]">
        {rest.map((a) => (
          <div key={a.id} className="flex items-center gap-3 border-b border-sa-blue/10 px-4 py-3 last:border-b-0">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[17px] font-semibold">
                <span className={a.status === "disabled" ? "text-sa-gray line-through" : ""}>{a.name}</span>
                {a.role === "admin" ? <span className="rounded-full bg-ink px-2 py-0.5 text-[12px] font-bold text-white">Admin</span> : null}
                {a.status === "disabled" ? <span className="rounded-full bg-sa-red/10 px-2 py-0.5 text-[12px] font-bold text-sa-red">Off</span> : null}
                {a.id === meId ? <span className="text-[13px] text-sa-gray">(you)</span> : null}
              </div>
              <div className="truncate text-[14px] text-sa-gray">{a.email}</div>
            </div>
            <button type="button" onClick={() => setOpen(a)} className={btn.secondary + " min-h-11 px-3 text-[15px]"}>Manage</button>
          </div>
        ))}
      </div>
      <ManageSheet key={open?.id ?? "none"} account={open} meId={meId} onClose={close} />
    </div>
  );
}

function ManageSheet({ account, meId, onClose }: { account: AccountRow | null; meId: string; onClose: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [emailed, setEmailed] = useState(false);
  if (!account) return null;
  const self = account.id === meId;
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      setError("");
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Try again.");
      else after?.();
    });

  return (
    <Sheet open onClose={onClose} title={account.name}>
      <p className="m-0 text-[15px] text-sa-gray">{account.email}{account.phone ? ` · ${account.phone}` : ""} · Member ID {account.member_id ?? "—"}</p>

      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-center gap-2 text-[17px] font-bold"><KeyRound size={18} aria-hidden /> Reset password</div>
        <p className="m-0 text-[15px] text-sa-gray">Makes a one-time link. They tap it and choose a new password. It works for 24 hours.</p>
        {link ? (
          <>
            <code className="break-all rounded-xl bg-[#EEF3FA] px-3 py-2 text-[13px]">{link}</code>
            <CopyButton value={link} label="Copy link (to text it)" />
          </>
        ) : (
          <button type="button" disabled={pending} onClick={() => start(async () => {
            setError("");
            const r = await makeResetLink(account.id);
            if (r.ok) setLink(r.link); else setError(r.error);
          })} className={btn.secondary}>Make a reset link</button>
        )}
        <button type="button" disabled={pending || emailed} onClick={() => run(() => emailResetLink(account.id), () => setEmailed(true))} className={btn.quiet}>
          <Mail size={16} aria-hidden className="mr-1.5" /> {emailed ? "Reset email sent ✓" : "Email a reset link to them"}
        </button>
      </div>

      {!self ? (
        <div className="flex flex-col gap-2">
          {account.role === "leader" ? (
            <button type="button" disabled={pending} onClick={() => window.confirm(`Make ${account.name} an admin?`) && run(() => setAccount(account.id, { role: "admin" }), onClose)} className={btn.secondary}>Make admin</button>
          ) : (
            <button type="button" disabled={pending} onClick={() => run(() => setAccount(account.id, { role: "leader" }), onClose)} className={btn.secondary}>Remove admin (keep as leader)</button>
          )}
          {account.status === "active" ? (
            <button type="button" disabled={pending} onClick={() => window.confirm(`Turn off ${account.name}'s account? They can't sign in until it's turned back on.`) && run(() => setAccount(account.id, { status: "disabled" }), onClose)} className={btn.quiet + " text-sa-red"}>Turn off account</button>
          ) : (
            <button type="button" disabled={pending} onClick={() => run(() => setAccount(account.id, { status: "active" }), onClose)} className={btn.quiet}>Turn account back on</button>
          )}
        </div>
      ) : (
        <p className="m-0 text-[14px] text-sa-gray">You can&apos;t change your own role. Another admin can.</p>
      )}
      <ErrorNote>{error}</ErrorNote>
    </Sheet>
  );
}
