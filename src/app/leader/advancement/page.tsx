import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { troopToday } from "@/lib/format";
import { ADVANCEMENT_COLUMNS, DONE_DAYS, type AdvancementRow } from "@/lib/advancement";
import { Board, type ScoutOption } from "./board";

export const metadata: Metadata = { title: "Conferences & boards" };

function daysBefore(iso: string, days: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export default async function AdvancementPage() {
  const supabase = await createClient();
  const today = troopToday();
  const [{ data: rows }, { data: scouts }] = await Promise.all([
    supabase
      .from("advancements")
      .select(ADVANCEMENT_COLUMNS)
      .or(`stage.neq.done,board_on.gte.${daysBefore(today, DONE_DAYS)}`),
    supabase.from("scouts").select("id, first_name, last_name, patrol").eq("active", true).order("last_name").order("first_name"),
  ]);
  return <Board items={(rows ?? []) as unknown as AdvancementRow[]} scouts={(scouts ?? []) as ScoutOption[]} today={today} />;
}
