import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dateRange, METHOD_LABEL, money } from "@/lib/format";
import { EVENT_COLUMNS, REG_COLUMNS, payState, paymentOf, scoutName, sortByName, type EventRow, type RegistrationRow } from "@/lib/trips";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Roster" };

const PAY_TEXT = { unpaid: "Unpaid", reported: "Reported", confirmed: "Paid", not_received: "Not received", free: "—" } as const;

export default async function PrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireLeader();
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle();
  if (!ev) notFound();
  const event = ev as unknown as EventRow;
  const [{ data: regs }, { data: parts }, { data: adults }] = await Promise.all([
    supabase.from("registrations").select(REG_COLUMNS).eq("event_id", id).eq("status", "going"),
    supabase.from("event_parts").select("id, label").eq("event_id", id).order("sort"),
    supabase.from("adult_signups").select("accounts(name, phone), adult_signup_parts(event_part_id)").eq("event_id", id),
  ]);
  const rows = sortByName((regs ?? []) as unknown as RegistrationRow[]);
  const free = event.cost_cents === 0;
  const adultRows = (adults ?? []).map((a) => ({
    name: (a.accounts as unknown as { name: string } | null)?.name ?? "",
    phone: (a.accounts as unknown as { phone: string | null } | null)?.phone ?? "",
    parts: new Set((a.adult_signup_parts as { event_part_id: string }[]).map((p) => p.event_part_id)),
  })).sort((a, b) => a.name.localeCompare(b.name));
  const th = "border-b-2 border-ink px-2 py-1.5 text-left text-[13px] font-bold";
  const td = "border-b border-[#bbb] px-2 py-1.5 align-top text-[14px]";

  return (
    <div className="print-sheet mx-auto max-w-[900px] rounded-2xl bg-surface p-6 text-ink shadow-float">
      <div className="no-print mb-4 flex justify-end"><PrintButton /></div>
      <h1 className="m-0 text-[24px] font-extrabold">{event.title}</h1>
      <p className="m-0 text-[15px]">
        Troop 61, Stony Point, NY · {dateRange(event.starts_on, event.ends_on)}{event.location ? ` · ${event.location}` : ""}
      </p>
      {event.meet_details ? <p className="m-0 text-[14px]">Meet: {event.meet_details}</p> : null}

      <h2 className="mb-1 mt-5 text-[18px] font-bold">Scouts ({rows.length})</h2>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={th + " w-8"}>✓</th>
            <th className={th}>Scout</th>
            <th className={th}>Patrol</th>
            {!free ? <th className={th}>Payment</th> : null}
            <th className={th}>Parent contact</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const p = paymentOf(r);
            const s = payState(r, event.cost_cents);
            return (
              <tr key={r.id} className="break-inside-avoid">
                <td className={td}><span className="inline-block h-4 w-4 border border-ink" /></td>
                <td className={td + " font-semibold"}>{scoutName(r)}</td>
                <td className={td}>{r.scouts?.patrol ?? ""}</td>
                {!free ? <td className={td}>{PAY_TEXT[s]}{p && s !== "unpaid" ? ` · ${METHOD_LABEL[p.method]} ${money(p.amount_cents)}` : ""}</td> : null}
                <td className={td}>{[r.parent_name, r.parent_contact].filter(Boolean).join(" · ")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h2 className="mb-1 mt-6 text-[18px] font-bold">Adults ({adultRows.length})</h2>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={th}>Adult</th>
            <th className={th}>Phone</th>
            {(parts ?? []).map((p) => <th key={p.id} className={th + " text-center"}>{p.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {adultRows.map((a) => (
            <tr key={a.name}>
              <td className={td + " font-semibold"}>{a.name}</td>
              <td className={td}>{a.phone}</td>
              {(parts ?? []).map((p) => <td key={p.id} className={td + " text-center"}>{a.parts.has(p.id) ? "✓" : ""}</td>)}
            </tr>
          ))}
          <tr>
            <td className={td + " font-bold"} colSpan={2}>Adults per part</td>
            {(parts ?? []).map((p) => {
              const n = adultRows.filter((a) => a.parts.has(p.id)).length;
              return <td key={p.id} className={td + ` text-center font-bold ${n < 2 ? "text-sa-red" : ""}`}>{n}</td>;
            })}
          </tr>
        </tbody>
      </table>
      <p className="mt-6 text-[12px] text-sa-gray">Printed {new Date().toLocaleDateString("en-US", { timeZone: "America/New_York" })} · Contains private contact details — please shred after the trip.</p>
    </div>
  );
}
