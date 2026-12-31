import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronRight, Plus, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { compactRange, midSentence, money } from "@/lib/format";
import { EVENT_COLUMNS, isArchived, payState, type EventRow, type RegistrationRow } from "@/lib/trips";
import { Card, PageTitle, btn } from "@/components/ui";

export const metadata: Metadata = { title: "Events" };

type Row = EventRow & { registrations: Pick<RegistrationRow, "status" | "payments" | "guests">[]; adult_signups: { id: string }[] };

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const past = tab === "past";
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select(`${EVENT_COLUMNS}, registrations(status, guests, payments(status)), adult_signups(id)`)
    .order("starts_on", { ascending: !past });
  const all = (data ?? []) as unknown as Row[];
  const events = all.filter((e) => isArchived(e) === past);

  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <PageTitle>Events</PageTitle>
        <Link href="/leader/events/new" className={btn.cta + " h-12 text-[17px]"}>
          <Plus size={20} aria-hidden /> New event
        </Link>
      </div>

      <div role="tablist" className="glass grid grid-cols-2 rounded-2xl p-1">
        {[
          { href: "/leader/events", label: "Upcoming", on: !past },
          { href: "/leader/events?tab=past", label: "Past", on: past },
        ].map((t) => (
          <Link
            key={t.label}
            href={t.href}
            role="tab"
            aria-selected={t.on}
            className={`flex h-11 items-center justify-center rounded-xl text-[16px] font-semibold transition ${t.on ? "bg-surface text-sa-blue shadow" : "text-sa-gray"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {events.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <CalendarDays size={40} className="text-sa-pale" aria-hidden />
          <p className="m-0 text-[17px] text-sa-gray">
            {past ? "No past events yet. Trips move here the day after they end." : "No upcoming events. Tap New event to plan one."}
          </p>
        </Card>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {events.map((e) => {
            const going = e.registrations.filter((r) => r.status === "going");
            const paid = going.filter((r) => payState(r, e.cost_cents) === "confirmed").length;
            const reported = going.filter((r) => payState(r, e.cost_cents) === "reported").length;
            const free = e.cost_cents === 0;
            // Everyone going: scouts, leaders and family members (same count as the trip page).
            const people = going.length + (e.adult_signups?.length ?? 0) + (e.guests_allowed ? going.reduce((n, r) => n + (r.guests ?? 0), 0) : 0);
            return (
              <li key={e.id}>
                <Link href={`/leader/events/${e.id}`} className="glass shadow-float flex items-center gap-3 rounded-[20px] p-4 transition active:scale-[.99]">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[19px] font-bold leading-tight">{e.title}</span>
                      {e.status === "draft" ? <Tag>Draft</Tag> : null}
                      {e.status === "cancelled" ? <Tag red>Cancelled</Tag> : null}
                    </div>
                    <div className="text-[15px] text-sa-gray">
                      {compactRange(e.starts_on, e.ends_on)} · {free ? (e.outside_cents ? `${money(e.outside_cents)} ${e.outside_payee ? midSentence(e.outside_payee) : "elsewhere"}` : "Free") : money(e.cost_cents)}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-sa-blue">
                        <Users size={17} aria-hidden /> {people} going
                      </span>
                      {!free ? <span className="text-ok">{paid} paid</span> : null}
                      {reported ? <span className="font-semibold text-pending">{reported} to confirm</span> : null}
                    </div>
                  </div>
                  <ChevronRight size={22} className="shrink-0 text-sa-pale" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Tag({ children, red }: { children: React.ReactNode; red?: boolean }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[13px] font-semibold ${red ? "bg-sa-red/10 text-sa-red" : "bg-sa-tan/60 text-sa-gray"}`}>
      {children}
    </span>
  );
}
