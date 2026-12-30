"use client";

import { useState, useTransition } from "react";
import { Check, ExternalLink } from "lucide-react";
import { saveCampScout } from "@/app/leader/actions";
import { CopyButton } from "@/components/copy-button";
import { ErrorNote, btn, field, labelCls } from "@/components/ui";
import { money, shortDate } from "@/lib/format";
import { CAMP_STAGE_LABEL, campMessage, campPrice, campStage, type BadgeFee, type CampInfo, type CampScout, type CampStage } from "@/lib/camp";

export type CampData = { info: CampInfo; byReg: Record<string, CampScout>; title: string; today: string; siteUrl: string; fees: Record<string, BadgeFee[]> };

export type CampFilter = "all" | "no_link" | "deposit_due" | "not_paid";

export const CAMP_FILTERS: { id: CampFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "no_link", label: "No link yet" },
  { id: "deposit_due", label: "Deposit due" },
  { id: "not_paid", label: "Not paid in full" },
];

export function campMatches(f: CampFilter, c: CampScout): boolean {
  if (f === "no_link") return !c.portal_url;
  if (f === "deposit_due") return !c.deposit_paid_on;
  if (f === "not_paid") return !c.paid_in_full_on;
  return true;
}

const TONE: Record<CampStage, string> = {
  no_link: "border-line bg-soft text-sa-gray",
  link_ready: "border-pending-border bg-pending-bg text-pending",
  sent: "border-sa-blue/25 bg-sa-blue/[.07] text-sa-blue",
  deposit: "border-sa-blue/25 bg-sa-blue/[.07] text-sa-blue",
  paid: "border-ok-border bg-ok-bg text-ok",
};

export function CampBadge({ c }: { c: CampScout }) {
  const stage = campStage(c);
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[13px] font-semibold ${TONE[stage]}`}>
      {stage === "paid" ? <Check size={14} aria-hidden /> : null}
      {CAMP_STAGE_LABEL[stage]}
    </span>
  );
}

/** Portal link, Copy message and the payment ticks, inside a scout's sheet. */
export function CampSection({ c, camp, scoutFirst }: { c: CampScout; camp: CampData; scoutFirst: string }) {
  const [url, setUrl] = useState(c.portal_url ?? "");
  const [note, setNote] = useState(c.note ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const urlDirty = url.trim() !== (c.portal_url ?? "");
  const noteDirty = note.trim() !== (c.note ?? "");

  const save = (patch: Omit<Parameters<typeof saveCampScout>[0], "registrationId">) =>
    start(async () => {
      setError("");
      const res = await saveCampScout({ registrationId: c.registration_id, ...patch });
      if (!res.ok) setError(res.error);
    });

  const ticks: { key: "link_sent" | "deposit_paid" | "paid_in_full" | "trail_to_eagle"; label: string; on: boolean; when: string | null }[] = [
    { key: "link_sent", label: "Link sent", on: !!c.link_sent_on, when: c.link_sent_on },
    { key: "deposit_paid", label: `Deposit paid${camp.info.deposit_cents ? ` (${money(camp.info.deposit_cents)})` : ""}`, on: !!c.deposit_paid_on, when: c.deposit_paid_on },
    { key: "paid_in_full", label: "Paid in full", on: !!c.paid_in_full_on, when: c.paid_in_full_on },
    { key: "trail_to_eagle", label: `Trail to Eagle${camp.info.tte_cents ? ` (+${money(camp.info.tte_cents)})` : ""}`, on: c.trail_to_eagle, when: null },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
        <label className={labelCls}>
          Council Parent Portal link
          <input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoComplete="off" maxLength={300} placeholder="https://scoutingevent.com/…" className={field} />
        </label>
        {urlDirty ? (
          <button type="button" disabled={pending} onClick={() => save({ portal_url: url })} className={btn.primary}>
            {pending ? "Saving…" : "Save link"}
          </button>
        ) : c.portal_url ? (
          <div className="grid grid-cols-2 gap-2">
            <CopyButton value={campMessage({ scoutFirst, title: camp.title, portalUrl: c.portal_url, camp: camp.info, today: camp.today, familyUrl: c.family_token ? `${camp.siteUrl}/camp/${c.family_token}` : null })} label="Copy message" className={btn.primary} />
            <a href={c.portal_url} target="_blank" rel="noopener noreferrer" className={btn.secondary}>
              <ExternalLink size={18} aria-hidden /> Open
            </a>
          </div>
        ) : (
          <p className="m-0 text-[14px] text-sa-gray">Paste the link from the council portal. Then Copy message writes the note to send the family.</p>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        {ticks.map((t) => (
          <button key={t.key} type="button" aria-pressed={t.on} disabled={pending} onClick={() => save({ [t.key]: !t.on })}
            className="flex min-h-[54px] w-full items-center gap-3 border-b border-sa-blue/10 px-4 text-left last:border-b-0">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${t.on ? "border-ok bg-ok text-white" : "border-line"}`}>
              {t.on ? <Check size={18} strokeWidth={3} aria-hidden /> : null}
            </span>
            <span className="flex-1 text-[17px] font-semibold">{t.label}</span>
            {t.when ? <span className="text-[14px] text-sa-gray">{shortDate(t.when)}</span> : null}
          </button>
        ))}
      </div>

      <CostBox c={c} camp={camp} />

      <label className={labelCls}>
        Note for leaders (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. Paying in two parts" className={field} />
      </label>
      {noteDirty ? (
        <button type="button" disabled={pending} onClick={() => save({ note })} className={btn.secondary}>Save note</button>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

/** Camp price plus the supply fees of the badges this scout got into. */
function CostBox({ c, camp }: { c: CampScout; camp: CampData }) {
  const price = campPrice(camp.info, c, camp.today);
  const fees = camp.fees[c.registration_id] ?? [];
  const total = price + fees.reduce((n, f) => n + f.cents, 0);
  const row = "flex items-center justify-between gap-3";
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-soft px-4 py-3 text-[15px]">
      {fees.length ? (
        <>
          <div className={row}><span className="text-sa-gray">Camp</span><span className="tabular-nums">{money(price)}</span></div>
          {fees.map((f, i) => (
            <div key={i} className={row}><span className="text-sa-gray">{f.name} supply fee</span><span className="tabular-nums">{money(f.cents)}</span></div>
          ))}
        </>
      ) : null}
      <div className={row}>
        <span className="text-sa-gray">Camp cost for this scout</span>
        <strong className="text-[17px] tabular-nums">{money(total)}</strong>
      </div>
    </div>
  );
}

/** Troop totals for the Scouts tab: camp prices and badge supply fees. */
export function CampTotals({ camp, regIds }: { camp: CampData; regIds: string[] }) {
  let base = 0, fees = 0;
  for (const id of regIds) {
    const c = camp.byReg[id];
    if (!c) continue;
    base += campPrice(camp.info, c, camp.today);
    fees += (camp.fees[id] ?? []).reduce((n, f) => n + f.cents, 0);
  }
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-2xl bg-soft px-4 py-3 text-[15px]">
      <span className="text-sa-gray">Troop total</span>
      <span className="tabular-nums">
        {money(base)} camp{fees ? <> + {money(fees)} badge fees = <strong>{money(base + fees)}</strong></> : null}
      </span>
    </div>
  );
}
