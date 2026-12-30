import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, ShieldCheck, Sun, Tent, Wallet, type LucideIcon } from "lucide-react";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isArchived, type EventRow } from "@/lib/trips";
import { FEE_ROW_COLUMNS, FEE_SEASON_COLUMNS, feeRoster, feeTotals, type FeeScout, type FeeScoutRow, type FeeSeason } from "@/lib/fees";
import { PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Leaders" };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The leader home: one tile per tool. */
export default async function LeaderHome() {
  const me = await requireLeader();
  const supabase = await createClient();
  const admin = me.role === "admin";
  const [{ data: events }, { count: reported }, { data: adv }, { count: waiting }] = await Promise.all([
    supabase.from("events").select("id, title, event_type, starts_on, archived_at, auto_archive, ends_on, status").order("starts_on", { ascending: false }),
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "reported"),
    supabase.from("advancements").select("stage").neq("stage", "done"),
    admin
      ? supabase.from("accounts").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
  ]);
  type Ev = Pick<EventRow, "id" | "title" | "event_type" | "starts_on" | "archived_at" | "auto_archive" | "ends_on" | "status">;
  const all = (events ?? []) as Ev[];
  const upcoming = all.filter((e) => !isArchived(e) && e.status !== "cancelled").length;
  // The camp tile points at the next camp, or else the most recent one.
  const camps = all.filter((e) => e.event_type === "camp" && e.status !== "cancelled");
  const camp = camps.filter((e) => !isArchived(e)).at(-1) ?? camps[0] ?? null;
  let campLine = "Set up this year's camp";
  if (camp) {
    const { data: regs } = await supabase.from("registrations").select("id, camp_scouts(paid_in_full_on, portal_url, camp_picks(status))").eq("event_id", camp.id).eq("status", "going");
    const list = (regs ?? []).map((r) => {
      type C = { paid_in_full_on: string | null; portal_url: string | null; camp_picks: { status: string }[] | null };
      const c = r.camp_scouts as unknown as C | C[] | null;
      return Array.isArray(c) ? c[0] ?? null : c;
    });
    const notPaid = list.filter((c) => !c?.paid_in_full_on).length;
    const noLink = list.filter((c) => !c?.portal_url).length;
    // Picks to register: only for scouts paid in full.
    const toRegister = list.reduce((n, c) => n + (c?.paid_in_full_on ? (c.camp_picks ?? []).filter((p) => p.status === "picked").length : 0), 0);
    campLine = isArchived(camp)
      ? `${camp.title} has ended`
      : list.length
        ? [`${plural(list.length, "scout")}`, notPaid ? `${notPaid} not paid in full` : "all paid in full", noLink ? `${noLink} need a portal link` : "", toRegister ? `${plural(toRegister, "pick")} to register` : ""].filter(Boolean).join(" · ")
        : "No scouts signed up yet";
  }
  // The troop fee tile: the open season, or else the newest one.
  const { data: seasons } = await supabase.from("fee_seasons").select(FEE_SEASON_COLUMNS).order("starts_on", { ascending: false }).limit(5);
  const season = ((seasons ?? []) as FeeSeason[]).find((x) => x.status === "open") ?? null;
  let feeLine = "Start this season's fee";
  let feeBadge: string | undefined;
  if (season) {
    const [{ data: scoutRows }, { data: feeRows }] = await Promise.all([
      supabase.from("scouts").select("id, first_name, last_name, patrol, active"),
      supabase.from("fee_scouts").select(FEE_ROW_COLUMNS).eq("season_id", season.id),
    ]);
    const t = feeTotals(feeRoster(season, (scoutRows ?? []) as FeeScout[], (feeRows ?? []) as FeeScoutRow[]));
    feeLine = `${season.name}: ${t.paid} paid · ${t.notPaid} ${t.overdue ? "overdue" : "not paid"}`;
    feeBadge = t.reported ? `${plural(t.reported, "fee")} to confirm` : undefined;
  }
  const needConference = (adv ?? []).filter((a) => a.stage === "conference").length;
  const needBoard = (adv ?? []).filter((a) => a.stage === "board").length;

  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <PageTitle sub="What do you need today?">Hi {me.name.split(" ")[0]}</PageTitle>
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
        <Tile
          href="/leader/events"
          icon={Tent}
          title="Trips"
          line={upcoming ? `${plural(upcoming, "upcoming trip")}` : "No upcoming trips"}
          badge={reported ? `${plural(reported, "payment")} to confirm` : undefined}
          badgeHref="/leader/payments"
        />
        <Tile
          href={camp ? `/leader/events/${camp.id}` : "/leader/events/new"}
          icon={Sun}
          title="Summer camp"
          line={campLine}
        />
        <Tile
          href={season ? `/leader/fees/${season.id}` : "/leader/fees"}
          icon={Wallet}
          title="Troop fees"
          line={feeLine}
          badge={feeBadge}
        />
        <Tile
          href="/leader/advancement"
          icon={ClipboardCheck}
          title="Conferences & boards"
          line={needConference || needBoard ? `${needConference} need a conference · ${needBoard} need a board` : "No one waiting"}
        />
        {admin ? (
          <Tile
            href="/admin"
            icon={ShieldCheck}
            title="Admin"
            dark
            line="Approve leaders, backups, old trips"
            badge={waiting ? `${plural(waiting, "leader")} waiting` : undefined}
          />
        ) : null}
      </ul>
    </div>
  );
}

function Tile({
  href, icon: Icon, title, line, badge, badgeHref, dark = false,
}: { href: string; icon: LucideIcon; title: string; line: string; badge?: string; badgeHref?: string; dark?: boolean }) {
  return (
    <li className="glass shadow-float relative flex items-start gap-4 rounded-[22px] p-4 transition active:scale-[.99] sm:flex-col sm:gap-2 sm:p-5">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white ${dark ? "bg-night" : "bg-sa-blue"}`}>
        <Icon size={26} aria-hidden />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
      {/* The whole tile is the link (stretched over it); the badge link sits above it. */}
      <Link href={href} className="text-[21px] font-extrabold leading-tight after:absolute after:inset-0 after:rounded-[22px] after:content-['']">
        {title}
      </Link>
      <p className="m-0 text-[16px] text-sa-gray">{line}</p>
      {badge ? (
        badgeHref ? (
          <Link href={badgeHref} className="relative z-10 self-start rounded-full border border-pending-border bg-pending-bg px-3 py-1 text-[14px] font-bold text-pending">
            {badge}
          </Link>
        ) : (
          <span className="self-start rounded-full border border-pending-border bg-pending-bg px-3 py-1 text-[14px] font-bold text-pending">{badge}</span>
        )
      ) : null}
      </div>
    </li>
  );
}
