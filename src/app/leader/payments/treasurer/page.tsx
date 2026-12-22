import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { METHOD_LABEL, money, troopToday } from "@/lib/format";
import { payState, paymentOf, scoutingYear, type EventRow, type RegistrationRow } from "@/lib/trips";
import { Card, PageTitle, btn } from "@/components/ui";

export const metadata: Metadata = { title: "Treasurer" };

type Ev = Pick<EventRow, "id" | "title" | "starts_on" | "cost_cents" | "status"> & { registrations: Pick<RegistrationRow, "status" | "payments">[] };

export default async function TreasurerPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year: y } = await searchParams;
  const thisYear = scoutingYear(troopToday());
  const year = y && /^\d{4}$/.test(y) ? Number(y) : thisYear;
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select("id, title, starts_on, cost_cents, status, registrations(status, payments(amount_cents, method, status))")
    .gte("starts_on", `${year}-09-01`)
    .lte("starts_on", `${year + 1}-08-31`)
    .order("starts_on");
  const events = (data ?? []) as unknown as Ev[];

  const byMethod: Record<string, number> = { venmo: 0, zelle: 0, cash: 0, check: 0 };
  // Money received counts whatever happened later (withdrawn scout, cancelled trip): refunds are
  // handled offline, so Collected must still match the Venmo, Zelle and bank statements.
  // Expected and owed count only scouts still going on trips that are still on.
  const perEvent = events
    .map((e) => {
      const cancelled = e.status === "cancelled";
      const going = cancelled ? [] : e.registrations.filter((r) => r.status === "going");
      let got = 0, waiting = 0, unpaid = 0;
      for (const r of e.registrations) {
        const p = paymentOf(r);
        if (p?.status === "confirmed") { got += p.amount_cents; byMethod[p.method] += p.amount_cents; }
      }
      for (const r of going) {
        const s = payState(r, e.cost_cents);
        const p = paymentOf(r);
        if (s === "reported" && p) waiting += p.amount_cents;
        else if (s === "unpaid" || s === "not_received") unpaid += e.cost_cents;
      }
      return { ...e, cancelled, going: going.length, got, waiting, unpaid, expected: going.length * e.cost_cents };
    })
    .filter((e) => !e.cancelled || e.got > 0);
  const sum = (k: "got" | "waiting" | "unpaid") => perEvent.reduce((n, e) => n + e[k], 0);
  const collected = sum("got"), unconfirmed = sum("waiting"), owed = sum("unpaid");
  const maxMethod = Math.max(1, ...Object.values(byMethod));
  const years = [thisYear, thisYear - 1, thisYear - 2];

  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Link href="/leader/payments" className="text-[15px] font-semibold text-sa-blue">← Payments</Link>
      </div>
      <PageTitle sub={`Scouting year Sep ${year} – Aug ${year + 1}`}>Treasurer</PageTitle>
      <div className="flex gap-2">
        {years.map((yy) => (
          <Link key={yy} href={`/leader/payments/treasurer?year=${yy}`} aria-current={yy === year ? "page" : undefined}
            className={`rounded-full border px-3.5 py-2 text-[15px] font-semibold ${yy === year ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface text-sa-gray"}`}>
            {yy}–{String(yy + 1).slice(2)}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <div className="text-[14px] text-sa-gray">Collected</div>
          <div className="text-[28px] font-extrabold tabular-nums text-ok">{money(collected)}</div>
          {unconfirmed ? <div className="text-[14px] text-pending">+ {money(unconfirmed)} to confirm</div> : null}
        </Card>
        <Card className="p-4">
          <div className="text-[14px] text-sa-gray">Still owed</div>
          <div className="text-[28px] font-extrabold tabular-nums text-sa-red">{money(owed)}</div>
        </Card>
      </div>

      <Card className="flex flex-col gap-3 p-4">
        <div className="text-[17px] font-bold">By payment method</div>
        {Object.entries(byMethod).map(([m, cents]) => (
          <div key={m} className="flex items-center gap-3">
            <span className="w-16 text-[15px] font-semibold">{METHOD_LABEL[m]}</span>
            <span className="h-3 flex-1 overflow-hidden rounded-full bg-sa-blue/10">
              <span className="block h-full rounded-full bg-sa-blue" style={{ width: `${(cents / maxMethod) * 100}%` }} />
            </span>
            <span className="w-20 text-right text-[15px] font-semibold tabular-nums">{money(cents)}</span>
          </div>
        ))}
        <p className="m-0 text-[14px] text-sa-gray">Confirmed payments only. Match these against the Venmo, Zelle and bank statements.</p>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr className="text-left text-[13px] text-sa-gray">
              <th className="px-4 py-2.5 font-semibold">Event</th>
              <th className="px-2 py-2.5 text-right font-semibold">Collected</th>
              <th className="px-2 py-2.5 text-right font-semibold">Expected</th>
              <th className="px-4 py-2.5 text-right font-semibold">Open</th>
            </tr>
          </thead>
          <tbody>
            {perEvent.map((e) => (
              <tr key={e.id} className="border-t border-sa-blue/10">
                <td className="px-4 py-2.5"><Link href={`/leader/events/${e.id}`} className="font-semibold text-sa-blue">{e.title}</Link>{e.cancelled ? <span className="block text-[13px] text-sa-gray">Cancelled</span> : null}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">{e.cost_cents || e.got ? money(e.got) : "Free"}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">{e.cost_cents ? money(e.expected) : "—"}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                  {e.unpaid ? <div className="text-sa-red">{money(e.unpaid)} owed</div> : null}
                  {e.waiting ? <div className="text-[13px] text-pending">{money(e.waiting)} to confirm</div> : null}
                  {!e.unpaid && !e.waiting ? <span className="text-ok">✓</span> : null}
                </td>
              </tr>
            ))}
            {perEvent.length === 0 ? <tr><td colSpan={4} className="px-4 py-5 text-center text-sa-gray">No events this year.</td></tr> : null}
          </tbody>
        </table>
      </Card>

      <a href={`/leader/payments/export?year=${year}`} className={btn.secondary}>
        <Download size={20} aria-hidden /> Download spreadsheet (all payments)
      </a>
    </div>
  );
}
