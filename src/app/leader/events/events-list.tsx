"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, Search, Users } from "lucide-react";
import { Card, btn } from "@/components/ui";

export type EventCard = {
  id: string;
  title: string;
  status: string;
  startsOn: string;
  endsOn: string;
  when: string;
  cost: string;
  people: number;
  paid: number | null;
  reported: number;
  attention: string[];
};

type Chip = "all" | "2w" | "month" | "3m" | "attention" | "past3m" | "year";
const UPCOMING: { id: Chip; label: string }[] = [
  { id: "all", label: "All" },
  { id: "2w", label: "Next 2 weeks" },
  { id: "month", label: "This month" },
  { id: "3m", label: "Next 3 months" },
  { id: "attention", label: "Needs attention" },
];
const PAST: { id: Chip; label: string }[] = [
  { id: "all", label: "All" },
  { id: "past3m", label: "Last 3 months" },
  { id: "year", label: "This year" },
];

/** YYYY-MM-DD plus n months (day kept within the month, so May 31 − 3 months is Feb 28), then n days. */
function shift(iso: string, days: number, months = 0): string {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  const dt = new Date(Date.UTC(y, m - 1 + months, Math.min(d, last) + days));
  return dt.toISOString().slice(0, 10);
}

function matches(e: EventCard, chip: Chip, today: string): boolean {
  switch (chip) {
    case "2w": return e.startsOn <= shift(today, 14);
    // Anything happening this month, including a trip that started last month and is still on.
    case "month": return e.startsOn.slice(0, 7) <= today.slice(0, 7) && e.endsOn.slice(0, 7) >= today.slice(0, 7);
    case "3m": return e.startsOn <= shift(today, 0, 3);
    case "attention": return e.attention.length > 0;
    case "past3m": return e.endsOn >= shift(today, 0, -3);
    case "year": return e.endsOn.slice(0, 4) === today.slice(0, 4);
    default: return true;
  }
}

const monthName = (iso: string) =>
  new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });

export function EventsList({ events, past, today }: { events: EventCard[]; past: boolean; today: string }) {
  const key = `t61.eventsFilter.${past ? "past" : "upcoming"}`;
  const chips = past ? PAST : UPCOMING;
  const [chip, setChip] = useState<Chip>("all");
  const [query, setQuery] = useState("");

  // Keep the filter when coming back from a trip.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null") as { chip?: Chip; query?: string } | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring saved filters once, after hydration
      if (saved?.chip && chips.some((c) => c.id === saved.chip)) setChip(saved.chip);
      if (typeof saved?.query === "string") setQuery(saved.query);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify({ chip, query })); } catch {}
  }, [key, chip, query]);

  const needs = events.filter((e) => e.attention.length > 0).length;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => matches(e, chip, today) && (!q || e.title.toLowerCase().includes(q)));
  }, [events, chip, query, today]);

  const groups: { month: string; items: EventCard[] }[] = [];
  for (const e of shown) {
    const m = e.startsOn.slice(0, 7);
    if (groups.at(-1)?.month !== m) groups.push({ month: m, items: [] });
    groups.at(-1)!.items.push(e);
  }
  const filtered = chip !== "all" || query.trim() !== "";

  if (events.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-3 p-8 text-center">
        <CalendarDays size={40} className="text-sa-pale" aria-hidden />
        <p className="m-0 text-[17px] text-sa-gray">
          {past ? "No past events yet. Trips move here the day after they end." : "No upcoming events. Tap New event to plan one."}
        </p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex h-[52px] items-center gap-2.5 rounded-[14px] border border-line bg-surface px-3.5">
        <Search size={20} className="text-sa-gray" aria-hidden />
        <span className="sr-only">Search trips</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search trips" className="min-w-0 flex-1 bg-transparent text-[17px] outline-none" />
      </label>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter trips">
        {chips.map((c) => (
          <button key={c.id} type="button" aria-pressed={chip === c.id} onClick={() => setChip(c.id)}
            className={`h-10 shrink-0 rounded-full border px-4 text-[15px] font-semibold transition ${chip === c.id ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface text-sa-gray"}`}>
            {c.label}{c.id === "attention" && needs ? ` (${needs})` : ""}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-6 text-center">
          <p className="m-0 text-[17px] text-sa-gray">{chip === "attention" && !query.trim() ? "Nothing needs attention. Nice work!" : "No trips match."}</p>
          {filtered ? <button type="button" onClick={() => { setChip("all"); setQuery(""); }} className={btn.secondary}>Clear filters</button> : null}
        </Card>
      ) : (
        groups.map((g) => (
          <section key={g.month} className="flex flex-col gap-2.5">
            <h2 className="m-0 mt-1 px-1 text-[15px] font-bold uppercase tracking-wide text-sa-gray">{monthName(g.month)}</h2>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {g.items.map((e) => <Row key={e.id} e={e} />)}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function Row({ e }: { e: EventCard }) {
  return (
    <li>
      <Link href={`/leader/events/${e.id}`} className="glass shadow-float flex items-center gap-3 rounded-[20px] p-4 transition active:scale-[.99]">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[19px] font-bold leading-tight">{e.title}</span>
            {e.status === "draft" ? <Tag>Draft</Tag> : null}
            {e.status === "cancelled" ? <Tag red>Cancelled</Tag> : null}
          </div>
          <div className="text-[15px] text-sa-gray">{e.when} · {e.cost}</div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-sa-blue">
              <Users size={17} aria-hidden /> {e.people} going
            </span>
            {e.paid !== null ? <span className="text-ok">{e.paid} paid</span> : null}
            {e.reported ? <span className="font-semibold text-pending">{e.reported} to confirm</span> : null}
          </div>
          {e.attention.filter((a) => a !== "Draft" && !/to confirm$/.test(a)).length ? (
            <div className="mt-0.5 flex flex-wrap gap-1.5">
              {e.attention.filter((a) => a !== "Draft" && !/to confirm$/.test(a)).map((a) => (
                <span key={a} className="rounded-full border border-pending-border bg-pending-bg px-2 py-0.5 text-[13px] font-semibold text-pending">{a}</span>
              ))}
            </div>
          ) : null}
        </div>
        <ChevronRight size={22} className="shrink-0 text-sa-pale" aria-hidden />
      </Link>
    </li>
  );
}

function Tag({ children, red }: { children: React.ReactNode; red?: boolean }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[13px] font-semibold ${red ? "bg-sa-red/10 text-sa-red" : "bg-sa-tan/60 text-sa-gray"}`}>
      {children}
    </span>
  );
}
