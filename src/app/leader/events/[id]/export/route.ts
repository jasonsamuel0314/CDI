import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { METHOD_LABEL } from "@/lib/format";
import { EVENT_COLUMNS, REG_COLUMNS, csv, csvResponse, payState, paymentOf, scoutName, sortByName, type EventRow, type RegistrationRow } from "@/lib/trips";

export async function GET(_req: Request, ctx: RouteContext<"/leader/events/[id]/export">) {
  const me = await getAccount();
  if (!me || me.status !== "active") return new Response("Sign in first", { status: 401 });
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle();
  if (!ev) return new Response("Not found", { status: 404 });
  const event = ev as unknown as EventRow;
  const { data } = await supabase.from("registrations").select(REG_COLUMNS).eq("event_id", id).eq("status", "going");
  const rows = sortByName((data ?? []) as unknown as RegistrationRow[]);
  const body = csv([
    ["Scout", "Patrol", "Payment", "Method", "Amount", "Note", "Parent", "Parent contact", ...(event.guests_allowed ? ["Family members"] : []), "Signed up"],
    ...rows.map((r) => {
      const p = paymentOf(r);
      return [
        scoutName(r), r.scouts?.patrol, payState(r, event.cost_cents), p ? METHOD_LABEL[p.method] : "",
        p ? (p.amount_cents / 100).toFixed(2) : "", p?.note, r.parent_name, r.parent_contact, ...(event.guests_allowed ? [String(r.guests ?? 0)] : []), r.created_at.slice(0, 10),
      ];
    }),
  ]);
  const slug = event.title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "event";
  return csvResponse(body, `${slug}-${event.starts_on}.csv`);
}
