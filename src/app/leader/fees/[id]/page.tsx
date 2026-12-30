import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Pencil } from "lucide-react";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { longDate, money, troopToday } from "@/lib/format";
import { FEE_ROW_COLUMNS, FEE_SEASON_COLUMNS, feeReminderHtml, feeRoster, feeTotals, type FeeScout, type FeeScoutRow, type FeeSeason } from "@/lib/fees";
import { PageTitle, SolidCard } from "@/components/ui";
import { ShareCard } from "@/app/leader/events/[id]/event-actions";
import { SeasonForm } from "../season-form";
import { FeeList, SeasonActions } from "./fee-list";

export const metadata: Metadata = { title: "Troop fee" };

export default async function FeeSeasonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; edit?: string }> }) {
  const { id } = await params;
  const { new: isNew, edit } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const me = await requireLeader();
  const supabase = await createClient();
  const [{ data: season }, { data: scouts }, { data: rows }, { data: settings }] = await Promise.all([
    supabase.from("fee_seasons").select(FEE_SEASON_COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("scouts").select("id, first_name, last_name, patrol, active"),
    supabase.from("fee_scouts").select(FEE_ROW_COLUMNS).eq("season_id", id),
    supabase.from("settings").select("venmo_username, zelle_contact").eq("id", 1).maybeSingle(),
  ]);
  if (!season) notFound();
  const s = season as FeeSeason;
  const entries = feeRoster(s, (scouts ?? []) as FeeScout[], (rows ?? []) as FeeScoutRow[]);
  const t = feeTotals(entries);
  const open = s.status === "open";
  const link = `${env.siteUrl}/fee/${s.public_code}`;
  const qr = await QRCode.toString(link, { type: "svg", margin: 1, color: { dark: "#003F87", light: "#FFFFFF" } });
  const overdue = troopToday() > s.due_on;

  if (edit === "1") {
    return (
      <div className="anim-fade-up flex flex-col gap-4">
        <PageTitle sub="Changing the fee changes it for every scout who hasn't got a different amount.">Edit {s.name}</PageTitle>
        <SeasonForm initial={s} />
      </div>
    );
  }

  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <PageTitle sub={`${money(s.amount_cents)} per scout · due ${longDate(s.due_on)}${open ? "" : " · closed"}`}>{s.name}</PageTitle>
        <Link href={`/leader/fees/${s.id}?edit=1`} className="flex shrink-0 items-center gap-1.5 rounded-full bg-sa-blue/10 px-3.5 py-2 text-[15px] font-semibold text-sa-blue">
          <Pencil size={16} aria-hidden /> Edit
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Paid" value={String(t.paid)} />
        <Stat label="To check" value={String(t.reported)} />
        <Stat label={overdue ? "Overdue" : "Not paid"} value={String(t.notPaid)} warn={overdue && t.notPaid > 0} />
        <Stat label="Collected" value={money(t.collected)} sub={`of ${money(t.expected)}`} />
      </div>

      {open ? (
        <ShareCard
          link={link}
          qrSvg={qr}
          title={s.name}
          fresh={isNew === "1"}
          freshText="Season started! Now share the link in Scoutbook."
          shareText={`Pay the ${s.name}`}
          qrTitle="Scan to pay the troop fee"
          emailHtml={feeReminderHtml(s, link, me.name, { venmo: !!settings?.venmo_username, zelle: !!settings?.zelle_contact }, overdue)}
        />
      ) : null}

      <FeeList
        seasonId={s.id}
        dueOn={s.due_on}
        entries={entries.map((e) => ({
          id: e.scout.id,
          name: `${e.scout.first_name} ${e.scout.last_name}`,
          patrol: e.scout.patrol,
          active: e.scout.active,
          state: e.state,
          owed: e.owed,
          custom: e.row?.amount_cents ?? null,
          waived: !!e.row?.waived,
          waiveNote: e.row?.waive_note ?? null,
          method: e.row?.method ?? null,
          note: e.row?.note ?? null,
          enteredBy: e.row?.entered_by ?? null,
          reportedAt: e.row?.reported_at ?? null,
        }))}
        seasonAmount={s.amount_cents}
      />
      <SeasonActions seasonId={s.id} open={open} />
    </div>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <SolidCard className={`px-4 py-3 ${warn ? "ring-2 ring-sa-red" : ""}`}>
      <div className="text-[14px] font-medium text-sa-gray">{label}</div>
      <div className="text-[26px] font-extrabold tabular-nums text-sa-blue">{value}</div>
      {sub ? <div className="text-[13px] text-sa-gray">{sub}</div> : null}
    </SolidCard>
  );
}
