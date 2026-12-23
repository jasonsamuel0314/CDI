import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, CircleHelp, LogOut, ShieldCheck } from "lucide-react";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { signOut } from "@/app/auth-actions";
import { Card, PageTitle, btn } from "@/components/ui";
import { CalendarLink, PaymentSettings, ProfileForm } from "./settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requireLeader();
  const supabase = await createClient();
  const { data: settings } = await supabase.from("settings").select("venmo_username, zelle_contact, calendar_token").eq("id", 1).single();

  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <PageTitle>Settings</PageTitle>

      <Section title="Troop payment accounts" sub="Parents see these on every paid trip.">
        <PaymentSettings venmo={settings?.venmo_username ?? ""} zelle={settings?.zelle_contact ?? ""} canEdit={me.role === "admin"} />
      </Section>

      <Section title="Family calendar link" sub="Share once in Scoutbook. Families get every troop event in their phone calendar.">
        <CalendarLink url={settings ? `${env.siteUrl}/calendar/${settings.calendar_token}` : ""} />
      </Section>

      <Section title="My account">
        <ProfileForm name={me.name} phone={me.phone ?? ""} email={me.email} />
      </Section>

      <Card className="overflow-hidden">
        <Link href="/help" className="flex min-h-[58px] items-center gap-3 border-b border-sa-blue/10 px-4 text-[17px] font-semibold">
          <CircleHelp size={22} className="text-sa-blue" aria-hidden /> <span className="flex-1">Help — how do I…?</span> <ChevronRight size={20} className="text-sa-pale" aria-hidden />
        </Link>
        {me.role === "admin" ? (
          <Link href="/admin" className="flex min-h-[58px] items-center gap-3 border-b border-sa-blue/10 px-4 text-[17px] font-semibold">
            <ShieldCheck size={22} className="text-sa-blue" aria-hidden /> <span className="flex-1">Admin: leaders, resets, old trips</span> <ChevronRight size={20} className="text-sa-pale" aria-hidden />
          </Link>
        ) : null}
        <form action={signOut}>
          <button type="submit" className="flex min-h-[58px] w-full items-center gap-3 px-4 text-left text-[17px] font-semibold text-sa-red">
            <LogOut size={22} aria-hidden /> Sign out
          </button>
        </form>
      </Card>
      <p className="m-0 px-1 text-center text-[14px] text-sa-gray">
        Signed in as {me.email} · {me.role === "admin" ? "Admin" : "Leader"}
      </p>
      <Link href="/" className={btn.quiet}>Public home page</Link>
    </div>
  );
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div>
        <h2 className="m-0 text-[18px] font-bold">{title}</h2>
        {sub ? <p className="m-0 text-[15px] text-sa-gray">{sub}</p> : null}
      </div>
      {children}
    </Card>
  );
}
