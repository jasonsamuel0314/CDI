import type { Metadata } from "next";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageTitle } from "@/components/ui";
import { EventForm } from "../event-form";

export const metadata: Metadata = { title: "New event" };

export default async function NewEventPage() {
  const me = await requireLeader();
  const supabase = await createClient();
  const { data: leaders } = await supabase.from("accounts").select("id, name").eq("status", "active").order("name");
  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <PageTitle sub="Parents see this on the trip link.">New event</PageTitle>
      <EventForm leaders={leaders ?? []} meId={me.id} />
    </div>
  );
}
