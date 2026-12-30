import type { NextRequest } from "next/server";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { METHOD_LABEL, troopToday } from "@/lib/format";
import { csv, csvResponse, scoutName, scoutingYear, type RegistrationRow } from "@/lib/trips";
import { feeOwed } from "@/lib/fees";

type FeeRow = {
  amount_cents: number | null; waived: boolean; paid_cents: number | null; method: string; note: string | null; pay_status: string; entered_by: string;
  reported_at: string; confirmed_at: string | null; confirmer: { name: string } | null;
  scouts: { first_name: string; last_name: string } | null;
  fee_seasons: { name: string; starts_on: string; amount_cents: number };
};

type Row = {
  amount_cents: number; method: string; note: string | null; status: string; entered_by: string;
  reported_at: string; confirmed_at: string | null; confirmer: { name: string } | null;
  registrations: Pick<RegistrationRow, "typed_name" | "scouts"> & { events: { title: string; starts_on: string } };
};

export async function GET(request: NextRequest) {
  const me = await getAccount();
  if (!me || me.status !== "active") return new Response("Sign in first", { status: 401 });
  const y = request.nextUrl.searchParams.get("year");
  const year = y && /^\d{4}$/.test(y) ? Number(y) : scoutingYear(troopToday());
  const supabase = await createClient();
  const { data } = await supabase
    .from("payments")
    .select("amount_cents, method, note, status, entered_by, reported_at, confirmed_at, confirmer:accounts!payments_confirmed_by_fkey(name), registrations!inner(typed_name, scouts(first_name, last_name, patrol), events!inner(title, starts_on))")
    .gte("registrations.events.starts_on", `${year}-09-01`)
    .lte("registrations.events.starts_on", `${year + 1}-08-31`);
  const { data: feeData } = await supabase
    .from("fee_scouts")
    .select("amount_cents, waived, paid_cents, method, note, pay_status, entered_by, reported_at, confirmed_at, confirmer:accounts!fee_scouts_confirmed_by_fkey(name), scouts(first_name, last_name), fee_seasons!inner(name, starts_on, amount_cents)")
    .not("pay_status", "is", null)
    .gte("fee_seasons.starts_on", `${year}-09-01`)
    .lte("fee_seasons.starts_on", `${year + 1}-08-31`);
  type Line = { date: string; title: string; scout: string; amount: number; method: string; status: string; entered_by: string; reported_at: string; confirmed_at: string | null; confirmer: string | undefined; note: string | null };
  const lines: Line[] = [
    ...((data ?? []) as unknown as Row[]).map((r) => ({
      date: r.registrations.events.starts_on, title: r.registrations.events.title, scout: scoutName(r.registrations), amount: r.amount_cents,
      method: r.method, status: r.status, entered_by: r.entered_by, reported_at: r.reported_at, confirmed_at: r.confirmed_at, confirmer: r.confirmer?.name, note: r.note,
    })),
    ...((feeData ?? []) as unknown as FeeRow[]).map((f) => ({
      date: f.fee_seasons.starts_on, title: f.fee_seasons.name, scout: f.scouts ? `${f.scouts.first_name} ${f.scouts.last_name}` : "", amount: f.paid_cents ?? feeOwed(f.fee_seasons, f),
      method: f.method, status: f.pay_status, entered_by: f.entered_by, reported_at: f.reported_at, confirmed_at: f.confirmed_at, confirmer: f.confirmer?.name, note: f.note,
    })),
  ];
  const rows = lines.sort((a, b) => (a.date + a.title + a.scout).localeCompare(b.date + b.title + b.scout));
  const body = csv([
    ["Event date", "Event", "Scout", "Amount", "Method", "Status", "Entered by", "Reported", "Confirmed", "Confirmed by", "Note"],
    ...rows.map((r) => [
      r.date, r.title, r.scout, (r.amount / 100).toFixed(2),
      METHOD_LABEL[r.method], r.status, r.entered_by, r.reported_at.slice(0, 10), r.confirmed_at?.slice(0, 10), r.confirmer, r.note,
    ]),
  ]);
  return csvResponse(body, `troop61-payments-${year}-${year + 1}.csv`);
}
