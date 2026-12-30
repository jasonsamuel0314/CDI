import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, PartyPopper, PieChart } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { METHOD_LABEL, compactRange, money, shortDate } from "@/lib/format";
import { isArchived, payState, scoutName, type EventRow, type RegistrationRow } from "@/lib/trips";
import { Card, PageTitle } from "@/components/ui";
import { ReviewButtons } from "./review-buttons";
import { FEE_ROW_COLUMNS, FEE_SEASON_COLUMNS, feeOwed, feeRoster, feeTotals, type FeeScout, type FeeScoutRow, type FeeSeason } from "@/lib/fees";

export const metadata: Metadata = { title: "Payments" };

type Reported = {
  id: string; amount_cents: number; method: string; note: string | null; reported_at: string;
  registrations: Pick<RegistrationRow, "typed_name" | "scouts" | "status"> & { events: Pick<EventRow, "id" | "title"> };
};
type Ev = Pick<EventRow, "id" | "title" | "starts_on" | "ends_on" | "cost_cents" | "archived_at" | "auto_archive" | "status"> & {
  registrations: Pick<RegistrationRow, "status" | "payments">[];
};

export default async function PaymentsPage() {
  const supabase = await createClient();
  const [{ data: rep }, { data: evs }, { data: seasonRows }, { data: feeRep }] = await Promise.all([
    supabase
      .from("payments")
      .select("id, amount_cents, method, note, reported_at, registrations!inner(typed_name, status, scouts(first_name, last_name, patrol), events!inner(id, title))")
      .eq("status", "reported")
      .order("reported_at"),
    supabase
      .from("events")
      .select("id, title, starts_on, ends_on, cost_cents, archived_at, auto_archive, status, registrations(status, payments(status))")
      .gt("cost_cents", 0)
      .neq("status", "cancelled")
      .order("starts_on"),
    supabase.from("fee_seasons").select(FEE_SEASON_COLUMNS).order("starts_on", { ascending: false }),
    supabase.from("fee_scouts").select(`${FEE_ROW_COLUMNS}, scouts(first_name, last_name)`).eq("pay_status", "reported").order("reported_at"),
  ]);
  const seasons = (seasonRows ?? []) as FeeSeason[];
  type FeeRep = FeeScoutRow & { scouts: { first_name: string; last_name: string } | null };
  const feeReported = ((feeRep ?? []) as unknown as FeeRep[]).map((f) => ({ ...f, season: seasons.find((x) => x.id === f.season_id)! })).filter((f) => f.season);
  const openSeason = seasons.find((x) => x.status === "open") ?? null;
  let seasonOwed: { notPaid: number; amount: number } | null = null;
  if (openSeason) {
    const [{ data: sc }, { data: fr }] = await Promise.all([
      supabase.from("scouts").select("id, first_name, last_name, patrol, active"),
      supabase.from("fee_scouts").select(FEE_ROW_COLUMNS).eq("season_id", openSeason.id),
    ]);
    const entries = feeRoster(openSeason, (sc ?? []) as FeeScout[], (fr ?? []) as FeeScoutRow[]);
    const t = feeTotals(entries);
    const amount = entries.filter((e) => ["due", "overdue", "not_received"].includes(e.state)).reduce((n, e) => n + e.owed, 0);
    if (t.notPaid) seasonOwed = { notPaid: t.notPaid, amount };
  }
  // Includes scouts withdrawn after their parent reported paying: the money may still have arrived.
  const reported = (rep ?? []) as unknown as Reported[];
  const owing = ((evs ?? []) as unknown as Ev[])
    .map((e) => {
      const going = e.registrations.filter((r) => r.status === "going");
      const unpaid = going.filter((r) => ["unpaid", "not_received"].includes(payState(r, e.cost_cents))).length;
      return { ...e, unpaid, archived: isArchived(e) };
    })
    .filter((e) => e.unpaid > 0);

  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <PageTitle sub="Check the troop Venmo or Zelle app, then confirm.">Payments</PageTitle>
        <Link href="/leader/payments/treasurer" className="flex shrink-0 items-center gap-1.5 rounded-full bg-sa-blue/10 px-3.5 py-2 text-[15px] font-semibold text-sa-blue">
          <PieChart size={18} aria-hidden /> Treasurer
        </Link>
      </div>

      <h2 className="m-0 mt-1 text-[19px] font-bold">To confirm ({reported.length + feeReported.length})</h2>
      {feeReported.length ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {feeReported.map((f) => (
            <li key={`${f.season_id}-${f.scout_id}`} className="glass shadow-float flex flex-col gap-3 rounded-[20px] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[18px] font-bold">{f.scouts ? `${f.scouts.first_name} ${f.scouts.last_name}` : "Scout"}</div>
                  <Link href={`/leader/fees/${f.season_id}`} className="text-[15px] text-sa-blue underline-offset-4 hover:underline">{f.season.name}</Link>
                </div>
                <div className="text-right">
                  <div className="text-[20px] font-extrabold tabular-nums">{money(f.paid_cents ?? feeOwed(f.season, f))}</div>
                  <div className="text-[14px] text-sa-gray">{f.method ? METHOD_LABEL[f.method] : ""} · {f.reported_at ? shortDate(f.reported_at.slice(0, 10)) : ""}</div>
                </div>
              </div>
              {f.note ? <div className="rounded-xl bg-soft px-3 py-2 text-[15px]">&ldquo;{f.note}&rdquo;</div> : null}
              <ReviewButtons fee={{ seasonId: f.season_id, scoutId: f.scout_id }} method={f.method ? METHOD_LABEL[f.method] : "payment"} />
            </li>
          ))}
        </ul>
      ) : null}
      {reported.length === 0 && feeReported.length === 0 ? (
        <Card className="flex items-center gap-3 p-5 text-[16px] text-sa-gray">
          <PartyPopper size={28} className="text-ok" aria-hidden /> All caught up. Nothing to confirm.
        </Card>
      ) : reported.length === 0 ? null : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {reported.map((p) => (
            <li key={p.id} className="glass shadow-float flex flex-col gap-3 rounded-[20px] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[18px] font-bold">{scoutName(p.registrations)}</div>
                  {p.registrations.status !== "going" ? (
                    <div className="text-[14px] font-semibold text-sa-red">Withdrawn from this trip. Confirm only if the money arrived.</div>
                  ) : null}
                  <Link href={`/leader/events/${p.registrations.events.id}`} className="text-[15px] text-sa-blue underline-offset-4 hover:underline">
                    {p.registrations.events.title}
                  </Link>
                </div>
                <div className="text-right">
                  <div className="text-[20px] font-extrabold tabular-nums">{money(p.amount_cents)}</div>
                  <div className="text-[14px] text-sa-gray">{METHOD_LABEL[p.method]} · {shortDate(p.reported_at.slice(0, 10))}</div>
                </div>
              </div>
              {p.note ? <div className="rounded-xl bg-soft px-3 py-2 text-[15px]">&ldquo;{p.note}&rdquo;</div> : null}
              <ReviewButtons paymentId={p.id} method={METHOD_LABEL[p.method]} />
            </li>
          ))}
        </ul>
      )}

      <h2 className="m-0 mt-2 text-[19px] font-bold">Still owed</h2>
      {owing.length === 0 && !seasonOwed ? (
        <Card className="p-5 text-[16px] text-sa-gray">Nobody owes money right now.</Card>
      ) : (
        <Card className="overflow-hidden">
          {openSeason && seasonOwed ? (
            <Link href={`/leader/fees/${openSeason.id}`} className="flex min-h-[60px] items-center gap-3 border-b border-sa-blue/10 px-4 py-3 last:border-b-0">
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold">{openSeason.name}</span>
                <span className="block text-[14px] text-sa-gray">Troop fee · due {shortDate(openSeason.due_on)}</span>
              </span>
              <span className="text-[15px] font-semibold text-sa-red">{seasonOwed.notPaid} unpaid · {money(seasonOwed.amount)}</span>
              <ChevronRight size={20} className="text-sa-pale" aria-hidden />
            </Link>
          ) : null}
          {owing.map((e) => (
            <Link key={e.id} href={`/leader/events/${e.id}`} className="flex min-h-[60px] items-center gap-3 border-b border-sa-blue/10 px-4 py-3 last:border-b-0">
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold">{e.title}</span>
                <span className="block text-[14px] text-sa-gray">{compactRange(e.starts_on, e.ends_on)}{e.archived ? " · archived" : ""}</span>
              </span>
              <span className="text-[15px] font-semibold text-sa-red">{e.unpaid} unpaid · {money(e.unpaid * e.cost_cents)}</span>
              <ChevronRight size={20} className="text-sa-pale" aria-hidden />
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
