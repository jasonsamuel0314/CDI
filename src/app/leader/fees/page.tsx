import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { money, shortDate } from "@/lib/format";
import { FEE_ROW_COLUMNS, FEE_SEASON_COLUMNS, feeRoster, feeTotals, seasonFor, type FeeScout, type FeeScoutRow, type FeeSeason } from "@/lib/fees";
import { Card, PageTitle } from "@/components/ui";
import { SeasonForm } from "./season-form";

export const metadata: Metadata = { title: "Troop fees" };

export default async function FeesPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const { start } = await searchParams;
  await requireLeader();
  const supabase = await createClient();
  const [{ data: seasons }, { data: scouts }, { data: rows }] = await Promise.all([
    supabase.from("fee_seasons").select(FEE_SEASON_COLUMNS).order("starts_on", { ascending: false }),
    supabase.from("scouts").select("id, first_name, last_name, patrol, active"),
    supabase.from("fee_scouts").select(FEE_ROW_COLUMNS),
  ]);
  const list = (seasons ?? []) as FeeSeason[];
  const open = list.find((s) => s.status === "open");
  const next = seasonFor();
  const summary = (s: FeeSeason) => feeTotals(feeRoster(s, (scouts ?? []) as FeeScout[], (rows ?? []) as FeeScoutRow[]));

  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <PageTitle sub="The fee every scout pays each season.">Troop fees</PageTitle>
      {!open && (start === "1" || list.length === 0) ? (
        <>
          <h2 className="m-0 text-[19px] font-bold">Start {next.label}</h2>
          <SeasonForm initial={{ name: `${next.label} Troop fee`, starts_on: next.starts_on, ends_on: next.ends_on, due_on: next.due_on }} />
        </>
      ) : null}
      {list.length ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {list.map((s) => {
            const sum = summary(s);
            return (
              <li key={s.id}>
                <Link href={`/leader/fees/${s.id}`} className="glass shadow-float flex items-center gap-3 rounded-[20px] p-4">
                  <div className="min-w-0 flex-1">
                    <div className="text-[18px] font-bold">{s.name}</div>
                    <div className="text-[15px] text-sa-gray">
                      {money(s.amount_cents)} · due {shortDate(s.due_on)} · {s.status === "open" ? `${sum.paid} paid, ${sum.notPaid} not paid` : `closed · ${money(sum.collected)} collected`}
                    </div>
                  </div>
                  <ChevronRight size={20} className="text-sa-pale" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      {!open && list.length > 0 && start !== "1" ? (
        <Link href="/leader/fees?start=1" className="glass shadow-float flex items-center gap-3 rounded-[20px] p-4 text-[17px] font-semibold text-sa-blue">
          <Plus size={20} aria-hidden /> Start {next.label}
        </Link>
      ) : null}
      {open ? <Card className="p-4 text-[15px] text-sa-gray">To start a new season, open {open.name} and close it first.</Card> : null}
    </div>
  );
}
