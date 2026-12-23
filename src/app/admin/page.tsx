import type { Metadata } from "next";
import Link from "next/link";
import { Lock, ShieldCheck } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { isUnlocked, UNLOCK_MINUTES } from "@/lib/admin-lock";
import { createClient } from "@/lib/supabase/server";
import { isArchived, payState, type EventRow, type RegistrationRow } from "@/lib/trips";
import { HomeEmblem } from "@/components/emblem";
import { lockAdmin } from "./actions";
import { UnlockForm } from "./unlock-form";
import { People, type AccountRow } from "./people";
import { ArchivedTrips } from "./archived-trips";
import { Backups } from "./backups";

export const metadata: Metadata = { title: "Admin" };

const TABS = [
  { id: "people", label: "People" },
  { id: "trips", label: "Old trips" },
  { id: "backups", label: "Backups" },
  { id: "activity", label: "Activity" },
] as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireAdmin();
  const { tab: t } = await searchParams;
  const tab = TABS.find((x) => x.id === t)?.id ?? "people";

  if (!(await isUnlocked(me.id))) {
    return (
      <main className="anim-fade-up mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center gap-5 px-6 py-10">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-night text-white"><Lock size={30} aria-hidden /></span>
        <div>
          <h1 className="m-0 text-[28px] font-extrabold tracking-tight">Admin area</h1>
          <p className="mt-1 text-[16px] text-sa-gray">Enter your password again to continue. It locks again after {UNLOCK_MINUTES} minutes.</p>
        </div>
        <UnlockForm email={me.email} />
        <Link href="/leader/settings" className="text-center text-[16px] font-semibold text-sa-blue">Back to the leader app</Link>
      </main>
    );
  }

  const supabase = await createClient();
  return (
    <>
      <header className="no-print sticky top-0 z-30 bg-night pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex h-[64px] max-w-[760px] items-center gap-3 px-4">
          <HomeEmblem size={36} />
          <div className="flex flex-1 flex-col leading-tight">
            <span className="flex items-center gap-1.5 text-[17px] font-extrabold"><ShieldCheck size={18} aria-hidden /> Admin</span>
            <span className="text-[13px] text-white/70">Troop 61 · {me.name}</span>
          </div>
          <form action={lockAdmin}>
            <button type="submit" className="flex h-11 items-center gap-1.5 rounded-full bg-white/15 px-4 text-[15px] font-semibold"><Lock size={16} aria-hidden /> Lock</button>
          </form>
        </div>
        <nav className="mx-auto flex max-w-[760px] gap-1 overflow-x-auto px-3 pb-2">
          {TABS.map((x) => (
            <Link key={x.id} href={`/admin?tab=${x.id}`} aria-current={tab === x.id ? "page" : undefined}
              className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold ${tab === x.id ? "bg-surface text-ink" : "text-white/80"}`}>
              {x.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="anim-fade-up mx-auto flex max-w-[760px] flex-col gap-4 px-4 pb-16 pt-5">
        {tab === "people" ? await peopleTab(supabase, me.id) : null}
        {tab === "trips" ? await tripsTab(supabase) : null}
        {tab === "backups" ? await backupsTab(supabase) : null}
        {tab === "activity" ? await activityTab(supabase) : null}
      </main>
    </>
  );
}

type Db = Awaited<ReturnType<typeof createClient>>;

async function peopleTab(supabase: Db, meId: string) {
  const { data } = await supabase.from("accounts").select("id, name, email, phone, member_id, role, status, created_at").order("name");
  return <People accounts={(data ?? []) as AccountRow[]} meId={meId} />;
}

async function tripsTab(supabase: Db) {
  const { data } = await supabase
    .from("events")
    .select("id, title, starts_on, ends_on, cost_cents, archived_at, auto_archive, registrations(status, payments(status))")
    .order("starts_on", { ascending: false });
  type Row = Pick<EventRow, "id" | "title" | "starts_on" | "ends_on" | "cost_cents" | "archived_at" | "auto_archive"> & { registrations: Pick<RegistrationRow, "status" | "payments">[] };
  const trips = ((data ?? []) as unknown as Row[]).filter(isArchived).map((e) => {
    const going = e.registrations.filter((r) => r.status === "going");
    return {
      id: e.id, title: e.title, starts_on: e.starts_on, ends_on: e.ends_on, going: going.length,
      unpaid: going.filter((r) => ["unpaid", "not_received", "reported"].includes(payState(r, e.cost_cents))).length,
    };
  });
  return <ArchivedTrips trips={trips} />;
}

async function backupsTab(supabase: Db) {
  const { data } = await supabase.from("backup_log").select("id, ran_at, kind, ok, message").order("ran_at", { ascending: false }).limit(30);
  return <Backups log={data ?? []} now={new Date().getTime()} />;
}

async function activityTab(supabase: Db) {
  const { data } = await supabase.from("activity_log").select("id, at, actor_label, action, details").order("at", { ascending: false }).limit(100);
  const describe = (action: string, d: Record<string, unknown>) => {
    const name = (d.title ?? [d.first_name, d.last_name].filter(Boolean).join(" ") ?? "") as string;
    return `${action.replace(".", " ")}${name ? ` · ${name}` : ""}${d.status ? ` · ${d.status}` : ""}${d.method ? ` · ${d.method}` : ""}`;
  };
  return (
    <div className="flex flex-col gap-3">
      <h1 className="m-0 text-[24px] font-extrabold">Recent activity</h1>
      <p className="m-0 text-[15px] text-sa-gray">The last 100 changes. Parent contact details are never stored here.</p>
      <div className="glass shadow-float overflow-hidden rounded-[20px]">
        {(data ?? []).map((a) => (
          <div key={a.id} className="border-b border-sa-blue/10 px-4 py-2.5 text-[15px] last:border-b-0">
            <div className="font-semibold">{describe(a.action, a.details as Record<string, unknown>)}</div>
            <div className="text-[13px] text-sa-gray">
              {a.actor_label} · {new Date(a.at).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            </div>
          </div>
        ))}
        {(data ?? []).length === 0 ? <p className="m-0 p-5 text-center text-sa-gray">Nothing yet.</p> : null}
      </div>
    </div>
  );
}
