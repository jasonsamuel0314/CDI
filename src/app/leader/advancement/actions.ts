"use server";

import { z } from "zod";
import { refresh } from "next/cache";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { troopToday } from "@/lib/format";
import { RANKS, type Step } from "@/lib/advancement";

type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s + "T12:00:00")), "Pick a date.");
const step = z.enum(["conference", "board"]);
const oops = (e?: { message?: string } | null): Result => {
  if (e?.message) console.error(e.message);
  return { ok: false, error: "That didn't save. Check your connection and try again." };
};

async function db() {
  await requireLeader();
  return createClient();
}

/** A scout is ready for a Scoutmaster conference for a rank. */
export async function addAdvancement(scoutId: string, rank: string): Promise<Result> {
  const supabase = await db();
  if (!uuid.safeParse(scoutId).success) return { ok: false, error: "Pick a scout." };
  if (!(RANKS as readonly string[]).includes(rank)) return { ok: false, error: "Pick a rank." };
  const { error } = await supabase.from("advancements").insert({ scout_id: scoutId, rank });
  if (error?.code === "23505") return { ok: false, error: `That scout is already on the list for ${rank}.` };
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

/** Set or clear the planned date (and a short note) for the next step. */
export async function planStep(id: string, which: Step, date: string, note: string): Promise<Result> {
  const supabase = await db();
  if (!uuid.safeParse(id).success || !step.safeParse(which).success) return { ok: false, error: "Unknown scout." };
  const cleanNote = note.trim().slice(0, 120);
  if (date && !isoDate.safeParse(date).success) return { ok: false, error: "Pick a date." };
  const patch =
    which === "conference"
      ? { conference_planned_on: date || null, conference_plan_note: date || cleanNote ? cleanNote || null : null }
      : { board_planned_on: date || null, board_plan_note: date || cleanNote ? cleanNote || null : null };
  const { error } = await supabase.from("advancements").update(patch).eq("id", id).eq("stage", which);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

/** Mark the conference or the board done on a date. The scout moves to the next column. */
export async function completeStep(id: string, which: Step, date: string): Promise<Result> {
  const supabase = await db();
  if (!uuid.safeParse(id).success || !step.safeParse(which).success) return { ok: false, error: "Unknown scout." };
  if (!isoDate.safeParse(date).success) return { ok: false, error: "Pick the date it happened." };
  if (date > troopToday()) return { ok: false, error: "That date is in the future. Pick the day it happened." };
  if (which === "board") {
    const { data: row } = await supabase.from("advancements").select("conference_on").eq("id", id).maybeSingle();
    if (row?.conference_on && date < row.conference_on) {
      return { ok: false, error: "The board can't be before the Scoutmaster conference." };
    }
  }
  const patch = which === "conference" ? { stage: "board", conference_on: date } : { stage: "done", board_on: date };
  const { data, error } = await supabase.from("advancements").update(patch).eq("id", id).eq("stage", which).select("id");
  if (error) return oops(error);
  if (!data?.length) return { ok: false, error: "Someone else already updated this scout. The page has been refreshed." };
  refresh();
  return { ok: true };
}

/** Undo the last step, for a tap on the wrong scout. */
export async function undoStep(id: string): Promise<Result> {
  const supabase = await db();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Unknown scout." };
  const { data: row, error: readError } = await supabase.from("advancements").select("stage").eq("id", id).maybeSingle();
  if (readError) return oops(readError);
  if (!row || row.stage === "conference") return { ok: false, error: "There's nothing to undo." };
  const patch = row.stage === "done" ? { stage: "board", board_on: null } : { stage: "conference", conference_on: null };
  const { error } = await supabase.from("advancements").update(patch).eq("id", id).eq("stage", row.stage);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

/** Take a scout off the list (added by mistake). */
export async function removeAdvancement(id: string): Promise<Result> {
  const supabase = await db();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Unknown scout." };
  const { error } = await supabase.from("advancements").delete().eq("id", id).neq("stage", "done");
  if (error) return oops(error);
  refresh();
  return { ok: true };
}
