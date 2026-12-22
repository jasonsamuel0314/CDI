import type { Metadata } from "next";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageTitle } from "@/components/ui";
import { EVENT_COLUMNS, type EventRow } from "@/lib/trips";
import { EventForm } from "../event-form";
import { StartFrom, type PastTrip } from "./start-from";

export const metadata: Metadata = { title: "New event" };

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const me = await requireLeader();
  const supabase = await createClient();
  const [{ data: leaders }, { data: source }, { data: trips }] = await Promise.all([
    supabase.from("accounts").select("id, name").eq("status", "active").order("name"),
    from && /^[0-9a-f-]{36}$/.test(from)
      ? supabase.from("events").select(EVENT_COLUMNS).eq("id", from).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("events").select("id, title, starts_on, ends_on, status").order("starts_on", { ascending: false }).limit(300),
  ]);
  // Copying a trip keeps the details but not the dates, the link or the sign-ups.
  const template = source
    ? { ...(source as unknown as EventRow), id: "", starts_on: "", ends_on: "", signup_deadline: null, status: "open" as const, title: `${(source as unknown as EventRow).title}` }
    : undefined;
  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <PageTitle sub={template ? "Copied from an earlier trip. Pick the new dates." : "Parents see this on the trip link."}>New event</PageTitle>
      <StartFrom trips={(trips as PastTrip[] | null) ?? []} copied={!!template} />
      <EventForm key={template ? from : "new"} event={template} leaders={leaders ?? []} meId={me.id} />
    </div>
  );
}
