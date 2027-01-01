import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { clockTime, compactRange, midSentence, money, troopToday } from "@/lib/format";
import { EVENT_COLUMNS, isArchived, payState, type EventRow, type RegistrationRow } from "@/lib/trips";
import { PageTitle, btn } from "@/components/ui";
import { EventsList, type EventCard } from "./events-list";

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
  // Date, then time (all-day first), then name. Soonest first; newest first for past trips.
  const dir = past ? -1 : 1;
  events.sort((x, y) =>
    dir * x.starts_on.localeCompare(y.starts_on) ||
    dir * (x.starts_at ?? "").localeCompare(y.starts_at ?? "") ||
    x.title.localeCompare(y.title));
  const cards: EventCard[] = events.map((e) => {
    const going = e.registrations.filter((r) => r.status === "going");
    const camp = e.event_type === "camp";
    const free = e.cost_cents === 0;
    const paid = going.filter((r) => payState(r, e.cost_cents) === "confirmed").length;
    const reported = going.filter((r) => payState(r, e.cost_cents) === "reported").length;
    const unpaid = !free && !camp ? going.filter((r) => !["confirmed", "reported"].includes(payState(r, e.cost_cents))).length : 0;
    const adults = e.adult_signups?.length ?? 0;
    const attention = [
      e.status === "draft" ? "Draft" : "",
      reported ? `${reported} to confirm` : "",
      unpaid ? `${unpaid} not paid` : "",
      going.length && !adults ? "No leaders yet" : "",
    ].filter(Boolean);
    return {
      id: e.id,
      title: e.title,
      status: e.status,
      startsOn: e.starts_on,
      endsOn: e.ends_on,
      when: compactRange(e.starts_on, e.ends_on) + (e.starts_at ? ` · ${clockTime(e.starts_at.slice(0, 5))}` : ""),
      cost: free ? (e.outside_cents ? `${money(e.outside_cents)} ${e.outside_payee ? midSentence(e.outside_payee) : "elsewhere"}` : "Free") : money(e.cost_cents),
      people: going.length + adults + (e.guests_allowed ? going.reduce((n, r) => n + (r.guests ?? 0), 0) : 0),
      paid: free ? null : paid,
      reported,
      attention: past || e.status === "cancelled" ? [] : attention,
    };
  });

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

      <EventsList key={past ? "past" : "upcoming"} events={cards} past={past} today={troopToday()} />
    </div>
  );
}
