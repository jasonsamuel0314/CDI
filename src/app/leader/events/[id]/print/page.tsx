import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { METHOD_LABEL, money, whenText } from "@/lib/format";
import { EVENT_COLUMNS, REG_COLUMNS, payState, paymentOf, scoutName, sortByName, type EventRow, type RegistrationRow } from "@/lib/trips";
import { DAYS_LABEL, PICK_COLUMNS, scheduleIndex, type CampPick, type CampSchedule } from "@/lib/camp";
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
  const camp = event.event_type === "camp" ? await campSchedules(supabase, id, rows) : null;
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
        Troop 61, Stony Point, NY · {whenText(event)}{event.location ? ` · ${event.location}` : ""}
      </p>
      {event.meet_details ? <p className="m-0 text-[14px]">Meet: {event.meet_details}</p> : null}

      <h2 className="mb-1 mt-5 text-[18px] font-bold">
        Scouts ({rows.length}){event.guests_allowed ? ` · family members (${rows.reduce((n, r) => n + (r.guests ?? 0), 0)})` : ""}
      </h2>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={th + " w-8"}>✓</th>
            <th className={th}>Scout</th>
            <th className={th}>Patrol</th>
            {!free ? <th className={th}>Payment</th> : null}
            <th className={th}>Parent contact</th>
            {event.guests_allowed ? <th className={th + " text-center"}>Family</th> : null}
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
                {event.guests_allowed ? <td className={td + " text-center"}>{r.guests || ""}</td> : null}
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
      {camp ? <CampPrint data={camp} th={th} td={td} /> : null}
      <p className="mt-6 text-[12px] text-sa-gray">Printed {new Date().toLocaleDateString("en-US", { timeZone: "America/New_York" })} · Contains private contact details — please shred after the trip.</p>
    </div>
  );
}

type CampPrintData = { schedule: CampSchedule; picks: CampPick[]; scouts: { id: string; name: string }[] };

async function campSchedules(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string, rows: RegistrationRow[]): Promise<CampPrintData> {
  const regIds = rows.map((r) => r.id);
  const [{ data: periods }, { data: badgeRows }, { data: picks }] = await Promise.all([
    supabase.from("camp_periods").select("id, sort, label").eq("event_id", eventId).order("sort"),
    supabase.from("camp_badges").select("id, name, prereq, min_age, fee_cents, note, camp_offerings(id, badge_id, period_id, span, days, note)").eq("event_id", eventId).order("name"),
    regIds.length ? supabase.from("camp_picks").select(PICK_COLUMNS).in("registration_id", regIds).in("status", ["got_in", "waitlist"]) : Promise.resolve({ data: [] }),
  ]);
  type BadgeRow = CampSchedule["badges"][number] & { camp_offerings: CampSchedule["offerings"] };
  const br = (badgeRows ?? []) as unknown as BadgeRow[];
  return {
    schedule: {
      periods: (periods ?? []) as CampSchedule["periods"],
      badges: br.map((b) => ({ id: b.id, name: b.name, prereq: b.prereq, min_age: b.min_age, fee_cents: b.fee_cents, note: b.note })),
      offerings: br.flatMap((b) => b.camp_offerings),
    },
    picks: (picks ?? []) as CampPick[],
    scouts: rows.map((r) => ({ id: r.id, name: scoutName(r) })),
  };
}

/** Each scout's class schedule (badges they got into, and waitlists), then the troop list by class. */
function CampPrint({ data, th, td }: { data: CampPrintData; th: string; td: string }) {
  const ix = scheduleIndex(data.schedule);
  const periods = data.schedule.periods;
  if (!periods.length) return null;
  const covers = (offeringId: string, sort: number) => {
    const o = ix.offering.get(offeringId);
    if (!o) return null;
    const start = ix.sortOf(o);
    return sort >= start && sort <= start + o.span - 1 ? { o, first: sort === start } : null;
  };
  const className = (offeringId: string) => {
    const o = ix.offering.get(offeringId)!;
    const b = ix.badge.get(o.badge_id);
    return `${b?.name ?? "Class"}${b?.prereq ? " ★" : ""}${o.days !== "all" ? ` (${DAYS_LABEL[o.days]})` : ""}`;
  };
  const withClasses = data.scouts.filter((s) => data.picks.some((p) => p.registration_id === s.id));
  const nameOf = new Map(data.scouts.map((s) => [s.id, s.name]));

  return (
    <>
      <h2 className="mb-1 mt-6 text-[18px] font-bold">Troop list by class</h2>
      <table className="w-full border-collapse">
        <thead><tr><th className={th}>Period</th><th className={th}>Class</th><th className={th}>Scouts</th></tr></thead>
        <tbody>
          {periods.flatMap((per) =>
            data.schedule.offerings
              .filter((o) => o.period_id === per.id)
              .map((o) => {
                const here = data.picks.filter((p) => p.offering_id === o.id);
                if (!here.length) return null;
                return (
                  <tr key={o.id} className="break-inside-avoid">
                    <td className={td}>{per.label}{o.span === 2 ? " (2 periods)" : ""}</td>
                    <td className={td + " font-semibold"}>{className(o.id)}</td>
                    <td className={td}>
                      {here.map((p) => `${nameOf.get(p.registration_id ?? "") ?? ""}${p.status === "waitlist" ? " (waitlist)" : ""}`).sort().join(", ")}
                    </td>
                  </tr>
                );
              }),
          )}
        </tbody>
      </table>

      {withClasses.map((s) => {
        const mine = data.picks.filter((p) => p.registration_id === s.id);
        const prereq = mine.some((p) => ix.badge.get(ix.offering.get(p.offering_id)?.badge_id ?? "")?.prereq);
        return (
          <section key={s.id} className="break-before-page pt-6">
            <h2 className="m-0 text-[20px] font-extrabold">{s.name}: merit badge classes</h2>
            <table className="mt-2 w-full border-collapse">
              <thead><tr><th className={th + " w-48"}>Period</th><th className={th}>Class</th></tr></thead>
              <tbody>
                {periods.map((per) => {
                  const here = mine.map((p) => ({ p, c: covers(p.offering_id, per.sort) })).filter((x) => x.c);
                  return (
                    <tr key={per.id}>
                      <td className={td + " font-semibold"}>{per.label}</td>
                      <td className={td}>
                        {here.length ? here.map(({ p, c }) => (
                          <div key={p.id}>
                            {c!.first ? className(p.offering_id) : `↳ ${className(p.offering_id)} continues`}
                            {p.status === "waitlist" ? " (waitlist)" : ""}
                          </div>
                        )) : <span className="text-sa-gray">Free period</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {prereq ? <p className="mt-2 text-[13px]">★ Has prerequisites: finish them before camp and bring proof.</p> : null}
          </section>
        );
      })}
    </>
  );
}
