import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EVENT_COLUMNS, type EventRow } from "@/lib/trips";
import { PageTitle } from "@/components/ui";
import { EventForm } from "../../event-form";

export const metadata: Metadata = { title: "Edit event" };

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireLeader();
  const supabase = await createClient();
  const [{ data: event }, { data: leaders }] = await Promise.all([
    supabase.from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("accounts").select("id, name").eq("status", "active").order("name"),
  ]);
  if (!event) notFound();
  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <PageTitle sub="Changes show on the trip link right away.">Edit event</PageTitle>
      <EventForm event={event as unknown as EventRow} leaders={leaders ?? []} meId={me.id} />
    </div>
  );
}
