import type { NextRequest } from "next/server";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { METHOD_LABEL, troopToday } from "@/lib/format";
import { csv, csvResponse, scoutName, scoutingYear, type RegistrationRow } from "@/lib/trips";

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
  const rows = ((data ?? []) as unknown as Row[]).sort((a, b) =>
    (a.registrations.events.starts_on + scoutName(a.registrations)).localeCompare(b.registrations.events.starts_on + scoutName(b.registrations)),
  );
  const body = csv([
    ["Event date", "Event", "Scout", "Amount", "Method", "Status", "Entered by", "Reported", "Confirmed", "Confirmed by", "Note"],
    ...rows.map((r) => [
      r.registrations.events.starts_on, r.registrations.events.title, scoutName(r.registrations), (r.amount_cents / 100).toFixed(2),
      METHOD_LABEL[r.method], r.status, r.entered_by, r.reported_at.slice(0, 10), r.confirmed_at?.slice(0, 10), r.confirmer?.name, r.note,
    ]),
  ]);
  return csvResponse(body, `troop61-payments-${year}-${year + 1}.csv`);
}
