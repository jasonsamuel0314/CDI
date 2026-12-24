"use server";

import { z } from "zod";
import { refresh } from "next/cache";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readSchedulePdf } from "@/lib/camp-schedule";
import { scheduleInput, type ScheduleDraft } from "@/lib/camp";
import { random } from "@/lib/token";

type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();
const MAX_PDF = 4 * 1024 * 1024;

/** Messages the database raises on purpose are written for people; anything else gets a plain retry note. */
function dbError(e: { message?: string } | null, fallback = "That didn't save. Check your connection and try again."): string {
  const m = e?.message ?? "";
  if (/^[A-Z][^]*[.!]$/.test(m) && m.length < 400 && !/violates|constraint|syntax|permission|relation|column/i.test(m)) return m;
  if (m) console.error(m);
  return fallback;
}

async function leaderDb() {
  const me = await requireLeader();
  return { me, supabase: await createClient() };
}

async function isCampEvent(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string) {
  const { data } = await supabase.from("events").select("id").eq("id", eventId).eq("event_type", "camp").maybeSingle();
  return !!data;
}

/** Read a schedule PDF with Claude. Nothing is saved: the leader checks the result first. */
export async function readCampSchedule(fd: FormData): Promise<{ ok: true; draft: ScheduleDraft; skipped: string[]; fileName: string } | { ok: false; error: string }> {
  const { supabase } = await leaderDb();
  const eventId = uuid.safeParse(fd.get("eventId"));
  if (!eventId.success || !(await isCampEvent(supabase, eventId.data))) return { ok: false, error: "That camp wasn't found." };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose the schedule PDF first." };
  if (file.size > MAX_PDF) return { ok: false, error: "That file is over 4 MB. Try a smaller PDF of just the schedule pages." };
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return { ok: false, error: "That isn't a PDF file." };
  const res = await readSchedulePdf(bytes);
  if (!res.ok) return res;
  return { ...res, fileName: file.name.slice(0, 100) };
}

const scheduleSchema = z.object({
  periods: z.array(z.string().trim().min(1, "Every class period needs a time.").max(40)).min(1, "Add at least one class period.").max(12),
  badges: z
    .array(
      z.object({
        key: z.string().max(60),
        name: z.string().trim().min(1, "Every badge needs a name.").max(80),
        prereq: z.boolean(),
        min_age: z.number().int().min(5).max(21).nullable(),
        fee_cents: z.number().int().min(0).max(100000),
        note: z.string().max(120),
        cells: z.array(z.enum(["", "all", "all2", "mon_tue", "wed_thu", "both_halves"])),
        unsure: z.boolean().optional(),
      }),
    )
    .max(200),
});

export async function saveCampSchedule(eventId: string, draft: ScheduleDraft, source: string): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(eventId).success) return { ok: false, error: "That camp wasn't found." };
  const parsed = scheduleSchema.safeParse(draft);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the schedule and try again." };
  const d = parsed.data;
  if (d.badges.some((b) => b.cells.length !== d.periods.length)) return { ok: false, error: "Check the schedule and try again." };
  const seen = new Set<string>();
  for (const b of d.badges) {
    const k = b.name.toLowerCase();
    if (seen.has(k)) return { ok: false, error: `${b.name} is listed twice. Keep one row for each badge.` };
    seen.add(k);
  }
  const { error } = await supabase.rpc("save_camp_schedule", { p_event: eventId, p_schedule: scheduleInput(d), p_source: source.slice(0, 120) });
  if (error) return { ok: false, error: dbError(error) };
  refresh();
  return { ok: true };
}

const statusSchema = z.object({ pickId: uuid, status: z.enum(["picked", "got_in", "waitlist", "full"]) });

/** Got in / Waitlist / Full (or back to Picked) for one pick. */
export async function setPickStatus(input: z.input<typeof statusSchema>): Promise<Result> {
  const { supabase } = await leaderDb();
  const p = statusSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Try that again." };
  const { data, error } = await supabase.from("camp_picks").update({ status: p.data.status }).eq("id", p.data.pickId).select("id");
  if (error) return { ok: false, error: dbError(error) };
  if (!data?.length) return { ok: false, error: "That pick was changed or removed. Refresh to see the latest." };
  refresh();
  return { ok: true };
}

const pickSchema = z.object({ registrationId: uuid, offeringId: uuid });

/** A leader picks a class for a scout (for a family that asked). */
export async function leaderPick(input: z.input<typeof pickSchema>): Promise<Result> {
  const { supabase } = await leaderDb();
  const p = pickSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Try that again." };
  const { error } = await supabase.rpc("camp_pick", { p_registration: p.data.registrationId, p_offering: p.data.offeringId });
  if (error) return { ok: false, error: dbError(error) };
  refresh();
  return { ok: true };
}

export async function leaderUnpick(pickId: string): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(pickId).success) return { ok: false, error: "Try that again." };
  const { error } = await supabase.from("camp_picks").delete().eq("id", pickId);
  if (error) return { ok: false, error: dbError(error) };
  refresh();
  return { ok: true };
}

/** A new camp page link for a family (the old one stops working), e.g. if it was shared around. */
export async function newFamilyLink(registrationId: string): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(registrationId).success) return { ok: false, error: "Try that again." };
  const { data: reg } = await supabase
    .from("registrations")
    .select("id, events!inner(event_type)")
    .eq("id", registrationId)
    .eq("events.event_type", "camp")
    .maybeSingle();
  if (!reg) return { ok: false, error: "That scout isn't signed up for a camp." };
  const { error } = await supabase.from("camp_scouts").upsert({ registration_id: registrationId, family_token: random(32) }, { onConflict: "registration_id" });
  if (error) return { ok: false, error: dbError(error) };
  refresh();
  return { ok: true };
}
