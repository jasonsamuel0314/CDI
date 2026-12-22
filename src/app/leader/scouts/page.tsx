import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PageTitle } from "@/components/ui";
import { ScoutsList } from "./scouts-list";

export const metadata: Metadata = { title: "Scouts" };

export default async function ScoutsPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("scouts").select("id, first_name, last_name, patrol, active").order("last_name").order("first_name");
  const scouts = data ?? [];
  return (
    <div className="anim-fade-up flex flex-col gap-4">
      <PageTitle sub={`${scouts.filter((s) => s.active).length} active scouts. Parents pick from this list on the trip link.`}>Scouts</PageTitle>
      <ScoutsList scouts={scouts} />
    </div>
  );
}
