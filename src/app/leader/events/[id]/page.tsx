import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Archive, Ban, CopyPlus, MapPin, Pencil, Printer, Sheet as SheetIcon } from "lucide-react";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { money, troopToday, whenText } from "@/lib/format";
import { EVENT_COLUMNS, REG_COLUMNS, isArchived, payState, scoutName, sortByName, type EventRow, type RegistrationRow } from "@/lib/trips";
import { Card, btn } from "@/components/ui";
import { Roster } from "./roster";
import { Adults } from "./adults";
import { EventActions, ShareCard } from "./event-actions";
import { announcementHtml } from "@/lib/announcement";
import { CAMP_COLUMNS, CAMP_SCOUT_COLUMNS, EMPTY_CAMP_SCOUT, PICK_COLUMNS, badgeFees, type CampInfo, type CampPick, type CampSchedule, type CampScout } from "@/lib/camp";
import type { CampData } from "./camp-scout";
import { ClassesTab, PicksTab, RegisterTab, type BadgeData } from "./camp-badges";

export const metadata: Metadata = { title: "Event" };
// Reading a camp schedule PDF with Claude can take a minute or two.
export const maxDuration = 300;

export default async function EventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; new?: string }> }) {
  const [{ id }, { tab, new: isNew }] = await Promise.all([params, searchParams]);
  const me = await requireLeader();
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle();
  if (!ev) notFound();
  const event = ev as unknown as EventRow;

  const isCamp = event.event_type === "camp";
  const [{ data: regs }, { data: parts }, { data: adults }, { data: scouts }, { data: leaders }, { data: settings }, { data: campRow }] = await Promise.all([
    supabase.from("registrations").select(REG_COLUMNS).eq("event_id", id).eq("status", "going"),
    supabase.from("event_parts").select("id, label, sort").eq("event_id", id).order("sort"),
    supabase.from("adult_signups").select("id, account_id, source, accounts(name, phone), adult_signup_parts(event_part_id)").eq("event_id", id),
    supabase.from("scouts").select("id, first_name, last_name, patrol").eq("active", true).order("last_name").order("first_name"),
    supabase.from("accounts").select("id, name").eq("id", event.leader_in_charge ?? "00000000-0000-0000-0000-000000000000"),
    supabase.from("settings").select("venmo_username, zelle_contact").eq("id", 1).maybeSingle(),
    isCamp ? supabase.from("camps").select(CAMP_COLUMNS).eq("event_id", id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const rows = sortByName((regs ?? []) as unknown as RegistrationRow[]);
  const guestTotal = event.guests_allowed ? rows.reduce((n, r) => n + (r.guests ?? 0), 0) : 0;
  let camp: CampData | null = null;
  let badges: BadgeData | null = null;
  if (isCamp) {
    const regIds = rows.map((r) => r.id);
    const none = Promise.resolve({ data: [] });
    const [{ data: cs }, { data: periods }, { data: badgeRows }, { data: picks }] = await Promise.all([
      regIds.length ? supabase.from("camp_scouts").select(CAMP_SCOUT_COLUMNS).in("registration_id", regIds) : none,
      supabase.from("camp_periods").select("id, sort, label").eq("event_id", id).order("sort"),
      supabase.from("camp_badges").select("id, name, prereq, min_age, fee_cents, note, camp_offerings(id, badge_id, period_id, span, days, note)").eq("event_id", id),
      regIds.length ? supabase.from("camp_picks").select(PICK_COLUMNS).in("registration_id", regIds).order("created_at") : none,
    ]);
    const info = (campRow as CampInfo | null) ?? { deposit_cents: 0, deposit_due: null, early_cents: 0, early_by: null, regular_cents: 0, tte_cents: 0, badges_open_on: null, picks_due: null };
    camp = {
      info,
      byReg: Object.fromEntries(((cs ?? []) as CampScout[]).map((c) => [c.registration_id, c])),
      title: event.title,
      today: troopToday(),
      siteUrl: env.siteUrl,
      fees: {},
    };
    type BadgeRow = CampSchedule["badges"][number] & { camp_offerings: CampSchedule["offerings"] };
    const br = (badgeRows ?? []) as unknown as BadgeRow[];
    badges = {
      eventId: id,
      title: event.title,
      today: camp.today,
      picksDue: info.picks_due,
      siteUrl: env.siteUrl,
      schedule: {
        periods: (periods ?? []) as CampSchedule["periods"],
        badges: br.map((b) => ({ id: b.id, name: b.name, prereq: b.prereq, min_age: b.min_age, fee_cents: b.fee_cents, note: b.note })),
        offerings: br.flatMap((b) => b.camp_offerings),
      },
      picks: (picks ?? []) as CampPick[],
      scouts: rows.map((r) => ({
        registrationId: r.id,
        name: scoutName(r),
        first: r.scouts?.first_name ?? scoutName(r),
        camp: camp!.byReg[r.id] ?? EMPTY_CAMP_SCOUT(r.id),
      })),
    };
    camp.fees = badgeFees(badges.picks, badges.schedule);
  }
  const paidInFull = camp ? Object.values(camp.byReg).filter((c) => c.paid_in_full_on).length : 0;
  const archived = isArchived(event);
  const free = event.cost_cents === 0;
  const states = rows.map((r) => payState(r, event.cost_cents));
  const paid = states.filter((s) => s === "confirmed").length;
  const reported = states.filter((s) => s === "reported").length;
  const collected = rows.reduce((sum, r, i) => {
    const p = Array.isArray(r.payments) ? r.payments[0] : r.payments;
    return states[i] === "confirmed" && p ? sum + p.amount_cents : sum;
  }, 0);
  const link = `${env.siteUrl}/trip/${event.public_code}`;
  const qr = await QRCode.toString(link, { type: "svg", margin: 1, color: { dark: "#003F87", light: "#FFFFFF" } });
  const campTabs = ["picks", "register", "classes"] as const;
  const view: "scouts" | "adults" | (typeof campTabs)[number] =
    tab === "adults" ? "adults" : isCamp && campTabs.includes(tab as (typeof campTabs)[number]) ? (tab as (typeof campTabs)[number]) : "scouts";
  const toRegister = badges ? badges.picks.filter((p) => p.status === "picked" && camp?.byReg[p.registration_id ?? ""]?.paid_in_full_on).length : 0;

  // Admins can set other leaders' days; they need the list of active leaders.
  const activeLeaders = me.role === "admin" && view === "adults"
    ? ((await supabase.from("accounts").select("id, name").eq("status", "active").order("name")).data ?? []) as { id: string; name: string }[]
    : null;
  // Leaders already on this event stay choosable (to take off), even if their account was turned off.
  for (const a of adults ?? []) {
    if (activeLeaders && !activeLeaders.some((l) => l.id === a.account_id)) {
      activeLeaders.push({ id: a.account_id as string, name: (a.accounts as unknown as { name: string } | null)?.name ?? "Leader" });
    }
  }
  const adultList = (adults ?? []).map((a) => ({
    accountId: a.account_id as string,
    name: (a.accounts as unknown as { name: string } | null)?.name ?? "Leader",
    phone: (a.accounts as unknown as { phone: string | null } | null)?.phone ?? null,
    partIds: (a.adult_signup_parts as { event_part_id: string }[]).map((p) => p.event_part_id),
    fromLink: a.source === "link",
  }));

  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <section className="relative overflow-hidden rounded-3xl bg-sa-blue px-5 pb-5 pt-4 text-white shadow-[0_12px_36px_rgba(0,63,135,.28)]">
        <div className="flex flex-wrap gap-2">
          {event.status === "draft" ? <Pill>Draft · link off</Pill> : null}
          {event.status === "cancelled" ? <Pill><Ban size={14} aria-hidden /> Cancelled</Pill> : null}
          {archived ? <Pill><Archive size={14} aria-hidden /> Archived · link off</Pill> : null}
        </div>
        <h1 className="mb-1 mt-2 text-[27px] font-extrabold leading-tight tracking-tight">{event.title}</h1>
        <p className="m-0 text-[16px] text-[#DCE6F3]">{whenText(event)}</p>
        {event.location ? (
          <p className="m-0 mt-1 flex items-center gap-1.5 text-[15px] text-[#DCE6F3]"><MapPin size={16} aria-hidden /> {event.location}</p>
        ) : null}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Stat n={rows.length} label="going" />
          {camp ? <Stat n={`${paidInFull}/${rows.length}`} label="paid in full" /> : free ? (event.outside_cents ? <Stat n={money(event.outside_cents)} label="paid elsewhere" /> : <Stat n="Free" label="no payments" />) : <Stat n={`${paid}/${rows.length}`} label="paid" />}
          {free ? <Stat n={adultList.length} label={camp ? "leaders" : "adults"} /> : <Stat n={money(collected)} label="collected" />}
        </div>
        {!isCamp && rows.length + adultList.length > 0 ? (
          <p className="mb-0 mt-3 rounded-xl bg-white/15 px-3 py-2 text-[15px] font-semibold">
            {[
              `${rows.length} scout${rows.length === 1 ? "" : "s"}`,
              `${adultList.length} leader${adultList.length === 1 ? "" : "s"}`,
              guestTotal ? `${guestTotal} family` : "",
            ].filter(Boolean).join(" · ")}{" "}
            = {rows.length + adultList.length + guestTotal} {rows.length + adultList.length + guestTotal === 1 ? "person" : "people"} going
          </p>
        ) : null}
        {reported ? (
          <p className="mb-0 mt-3 rounded-xl bg-white/15 px-3 py-2 text-[15px] font-semibold">{reported} payment{reported === 1 ? "" : "s"} waiting for you to confirm</p>
        ) : null}
        {leaders?.[0] ? <p className="mb-0 mt-3 text-[14px] text-[#DCE6F3]">Leader in charge: {leaders[0].name}</p> : null}
      </section>

      {!archived && event.status === "open" ? <ShareCard link={link} qrSvg={qr} title={event.title} fresh={isNew === "1"} emailHtml={announcementHtml(event, link, me.name, {
            // Same rule as the parent page: closed after the deadline day, or once the trip is full.
            signupsOpen: !(event.signup_deadline && event.signup_deadline < troopToday()) && !(event.max_scouts && rows.length >= event.max_scouts),
            venmo: !!settings?.venmo_username,
            zelle: !!settings?.zelle_contact,
            camp: camp?.info,
          })} /> : null}

      <div className="grid grid-cols-4 gap-2">
        <Link href={`/leader/events/${id}/edit`} className={btn.secondary + " flex-col gap-0.5 py-2 text-[14px]"}><Pencil size={20} aria-hidden /> Edit</Link>
        <Link href={`/leader/events/${id}/print`} className={btn.secondary + " flex-col gap-0.5 py-2 text-[14px]"}><Printer size={20} aria-hidden /> Print</Link>
        <a href={`/leader/events/${id}/export`} className={btn.secondary + " flex-col gap-0.5 py-2 text-[14px]"}><SheetIcon size={20} aria-hidden /> Sheet</a>
        <Link href={`/leader/events/new?from=${id}`} className={btn.secondary + " flex-col gap-0.5 py-2 text-[14px]"}><CopyPlus size={20} aria-hidden /> Copy</Link>
      </div>

      <div role="tablist" className={`glass grid rounded-2xl p-1 ${isCamp ? "grid-cols-5" : "grid-cols-2"}`}>
        {[
          { href: `/leader/events/${id}`, label: isCamp ? "Scouts" : `Scouts (${rows.length})`, on: view === "scouts" },
          ...(isCamp
            ? [
                { href: `/leader/events/${id}?tab=picks`, label: "Picks", on: view === "picks" },
                { href: `/leader/events/${id}?tab=register`, label: toRegister ? `Register (${toRegister})` : "Register", on: view === "register" },
                { href: `/leader/events/${id}?tab=classes`, label: "Classes", on: view === "classes" },
              ]
            : []),
          { href: `/leader/events/${id}?tab=adults`, label: isCamp ? "Leaders" : `Adults (${adultList.length})`, on: view === "adults" },
        ].map((t) => (
          <Link key={t.href} href={t.href} replace scroll={false} role="tab" aria-selected={t.on}
            className={`flex h-11 items-center justify-center rounded-xl px-1 text-center font-semibold leading-tight transition ${isCamp ? "text-[13.5px] sm:text-[15px]" : "text-[16px]"} ${t.on ? "bg-surface text-sa-blue shadow" : "text-sa-gray"}`}>
            {t.label}
          </Link>
        ))}
      </div>

      {badges && view === "picks" ? (
        <PicksTab d={badges} />
      ) : badges && view === "register" ? (
        <RegisterTab d={badges} />
      ) : badges && view === "classes" ? (
        <ClassesTab d={badges} />
      ) : view === "adults" ? (
        <Adults eventId={id} parts={parts ?? []} adults={adultList} meId={me.id} grid={isCamp} leaders={activeLeaders ?? undefined} />
      ) : (
        <Roster
          eventId={id}
          costCents={event.cost_cents}
          rows={rows}
          troop={(scouts ?? []).filter((s) => !rows.some((r) => r.scout_id === s.id))}
          allScouts={scouts ?? []}
          camp={camp}
          guestsAllowed={event.guests_allowed}
        />
      )}

      <Card className="p-4">
        <EventActions eventId={id} archived={archived} status={event.status} />
      </Card>
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-2.5 py-1 text-[13px] font-semibold">{children}</span>;
}

function Stat({ n, label }: { n: React.ReactNode; label: string }) {
  return (
    <div className="rounded-2xl bg-white/12 px-1 py-2.5" style={{ background: "rgb(255 255 255 / .12)" }}>
      <div className="text-[22px] font-extrabold tabular-nums leading-tight">{n}</div>
      <div className="text-[13px] text-[#DCE6F3]">{label}</div>
    </div>
  );
}
