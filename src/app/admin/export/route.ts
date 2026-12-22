import type { NextRequest } from "next/server";
import { getAccount } from "@/lib/auth";
import { isUnlocked } from "@/lib/admin-lock";
import { createClient } from "@/lib/supabase/server";
import { exportEverything } from "@/lib/backup";
import { troopToday } from "@/lib/format";
import { REG_COLUMNS, csv, csvResponse, paymentOf, payState, scoutName, sortByName, type RegistrationRow } from "@/lib/trips";

export async function GET(request: NextRequest) {
  const me = await getAccount();
  if (!me || me.status !== "active" || me.role !== "admin" || !(await isUnlocked(me.id))) return new Response("Unlock the admin area first", { status: 401 });
  const ids = (request.nextUrl.searchParams.get("ids") ?? "").split(",").filter((s) => /^[0-9a-f-]{36}$/.test(s)).slice(0, 500);

  if (ids.length === 0) {
    const body = JSON.stringify(await exportEverything(), null, 1);
    return new Response(body, {
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="troop61-backup-${troopToday()}.json"`, "Cache-Control": "no-store" },
    });
  }

  const supabase = await createClient();
  const { data: events } = await supabase.from("events").select("id, title, starts_on, cost_cents").in("id", ids).order("starts_on");
  const lines: (string | number | null | undefined)[][] = [["Event date", "Event", "Scout", "Payment", "Method", "Amount", "Parent", "Parent contact"]];
  for (const e of events ?? []) {
    const { data } = await supabase.from("registrations").select(REG_COLUMNS).eq("event_id", e.id).eq("status", "going");
    for (const r of sortByName((data ?? []) as unknown as RegistrationRow[])) {
      const p = paymentOf(r);
      lines.push([e.starts_on, e.title, scoutName(r), payState(r, e.cost_cents), p?.method, p ? (p.amount_cents / 100).toFixed(2) : "", r.parent_name, r.parent_contact]);
    }
  }
  return csvResponse(csv(lines), `troop61-old-trips-${troopToday()}.csv`);
}
