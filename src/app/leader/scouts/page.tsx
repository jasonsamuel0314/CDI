import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { PageTitle } from "@/components/ui";
import { ScoutsList } from "./scouts-list";
import { LeadersList, type Leader } from "./leaders-list";
import { RosterTabs } from "./roster-tabs";

export const metadata: Metadata = { title: "Roster" };

export default async function RosterPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const supabase = await createClient();
  const [{ data: scoutRows }, { data: adultRows }, { data: accountRows }] = await Promise.all([
    supabase.from("scouts").select("id, first_name, last_name, patrol, active").order("last_name").order("first_name"),
    supabase.from("adults").select("member_id, first_name, last_name, positions, phone, email"),
    supabase.from("accounts").select("name, phone, email, member_id, role, status"),
  ]);
  const scouts = scoutRows ?? [];
  const accounts = accountRows ?? [];

  // One list of adults: everyone on the Scoutbook roster, plus site accounts not on it.
  // Leaders type their member ID by hand when registering ("137 543 006"), so compare digits only.
  const digits = (id: string | null) => (id ?? "").replace(/\D/g, "");
  const byMember = new Map(accounts.filter((a) => digits(a.member_id)).map((a) => [digits(a.member_id), a]));
  const used = new Set<string>();
  const leaders: Leader[] = (adultRows ?? []).map((a) => {
    const acct = byMember.get(a.member_id);
    if (acct) used.add(a.member_id);
    return {
      key: a.member_id, first_name: a.first_name, last_name: a.last_name, positions: a.positions,
      phone: a.phone || acct?.phone || null, email: a.email || acct?.email || null,
      account: acct ? (acct.status as Leader["account"]) : "none", admin: acct?.role === "admin",
    };
  });
  for (const acct of accounts) {
    if (used.has(digits(acct.member_id))) continue;
    const parts = acct.name.trim().split(/\s+/);
    leaders.push({
      key: `acct-${acct.email}`, first_name: parts.length > 1 ? parts.slice(0, -1).join(" ") : acct.name, last_name: parts.length > 1 ? parts[parts.length - 1] : "",
      positions: null, phone: acct.phone, email: acct.email, account: acct.status as Leader["account"], admin: acct.role === "admin", notOnRoster: true,
    });
  }
  leaders.sort((x, y) => `${x.last_name} ${x.first_name}`.localeCompare(`${y.last_name} ${y.first_name}`));

  const activeScouts = scouts.filter((s) => s.active).length;
  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <PageTitle sub="Scouts and adult leaders. Parents pick scouts from this list on the trip link.">Roster</PageTitle>
      <RosterTabs
        initial={tab === "leaders" ? "leaders" : "scouts"}
        counts={{ scouts: activeScouts, leaders: leaders.length }}
        scouts={<ScoutsList scouts={scouts} />}
        leaders={<LeadersList leaders={leaders} registerUrl={`${env.siteUrl}/register`} />}
      />
    </div>
  );
}
