"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { firstError, str, type FormState } from "@/lib/validation";

type Result = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();
const oops = (e?: { message?: string } | null): Result => {
  if (e?.message) console.error(e.message);
  return { ok: false, error: "That didn't save. Check your connection and try again." };
};

async function leaderDb() {
  const me = await requireLeader();
  const supabase = await createClient();
  return { me, supabase };
}

const date = (msg: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, msg);
const dollars = z
  .string()
  .trim()
  .transform((s) => s.replace(/[$,\s]/g, ""))
  .refine((s) => /^\d{1,4}(\.\d{1,2})?$/.test(s), "Enter the fee like 50 or 50.00.")
  .transform((s) => Math.round(Number(s) * 100))
  .refine((c) => c > 0, "Enter the fee per scout.")
  .refine((c) => c <= 100000, "The fee can be at most $1,000.");

const seasonSchema = z
  .object({
    name: z.string().trim().min(2, "Give the fee a name.").max(80),
    amount: dollars,
    starts_on: date("Choose the season's start."),
    ends_on: date("Choose the season's end."),
    due_on: date("Choose the due date."),
  })
  .refine((s) => s.ends_on > s.starts_on, { message: "The season has to end after it starts." });

export async function saveSeason(_prev: FormState, fd: FormData): Promise<FormState> {
  const { me, supabase } = await leaderDb();
  const parsed = seasonSchema.safeParse({ name: str(fd, "name"), amount: str(fd, "amount"), starts_on: str(fd, "starts_on"), ends_on: str(fd, "ends_on"), due_on: str(fd, "due_on") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const s = parsed.data;
  const row = { name: s.name, amount_cents: s.amount, starts_on: s.starts_on, ends_on: s.ends_on, due_on: s.due_on };
  const id = str(fd, "id");
  if (id) {
    if (!uuid.safeParse(id).success) return { error: "Unknown season." };
    const { error } = await supabase.from("fee_seasons").update(row).eq("id", id);
    if (error) {
      console.error(error.message);
      return { error: "That didn't save. Check your connection and try again." };
    }
    redirect(`/leader/fees/${id}`);
  }
  const { data, error } = await supabase.from("fee_seasons").insert({ ...row, created_by: me.id }).select("id").single();
  if (error?.code === "23505") return { error: "Another season is still open. Close it first." };
  if (error || !data) {
    if (error) console.error(error.message);
    return { error: "That didn't save. Check your connection and try again." };
  }
  redirect(`/leader/fees/${data.id}?new=1`);
}

export async function setSeasonStatus(seasonId: string, status: "open" | "closed"): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(seasonId).success || !["open", "closed"].includes(status)) return { ok: false, error: "Unknown season." };
  if (status === "closed") {
    // Save who was on the list, so the closed season keeps its roster when scouts join or leave later.
    const { data: active, error: rosterError } = await supabase.from("scouts").select("id").eq("active", true);
    if (rosterError) return oops(rosterError);
    if (active?.length) {
      const saved = await supabase.from("fee_scouts").upsert(active.map((s) => ({ season_id: seasonId, scout_id: s.id })), { onConflict: "season_id,scout_id", ignoreDuplicates: true });
      if (saved.error) return oops(saved.error);
    }
  }
  const { error } = await supabase.from("fee_seasons").update({ status }).eq("id", seasonId);
  if (error?.code === "23505") return { ok: false, error: "Another season is open. Close it first." };
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

const key = z.object({ seasonId: uuid, scoutId: uuid });

/** Make sure the scout has a row for the season, keeping anything already there. */
async function ensureRow(supabase: Awaited<ReturnType<typeof createClient>>, seasonId: string, scoutId: string) {
  return supabase.from("fee_scouts").upsert({ season_id: seasonId, scout_id: scoutId }, { onConflict: "season_id,scout_id", ignoreDuplicates: true });
}

const recordSchema = key.extend({ method: z.enum(["venmo", "zelle", "cash", "check"]), note: z.string().trim().max(200) });

/** A leader records a fee they took themselves. It counts as paid. */
export async function recordFee(input: z.input<typeof recordSchema>): Promise<Result> {
  const { me, supabase } = await leaderDb();
  const parsed = recordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose how they paid." };
  const p = parsed.data;
  const now = new Date().toISOString();
  const { error } = await supabase.from("fee_scouts").upsert(
    {
      season_id: p.seasonId, scout_id: p.scoutId, method: p.method, note: p.note || null, pay_status: "confirmed",
      entered_by: "leader", reported_at: now, confirmed_by: me.id, confirmed_at: now, waived: false,
    },
    { onConflict: "season_id,scout_id" },
  );
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

/** Confirm a parent's report, mark it not received, or put it back to "to check". */
export async function reviewFee(input: z.input<typeof key>, verdict: "confirmed" | "not_received" | "reported"): Promise<Result> {
  const { me, supabase } = await leaderDb();
  const parsed = key.safeParse(input);
  if (!parsed.success || !["confirmed", "not_received", "reported"].includes(verdict)) return { ok: false, error: "Unknown fee." };
  const confirmed = verdict === "confirmed";
  const { error } = await supabase
    .from("fee_scouts")
    .update({ pay_status: verdict, confirmed_by: confirmed ? me.id : null, confirmed_at: confirmed ? new Date().toISOString() : null })
    .eq("season_id", parsed.data.seasonId)
    .eq("scout_id", parsed.data.scoutId)
    .not("pay_status", "is", null);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

/** Remove the payment (back to not paid). Keeps a waiver or a different amount. */
export async function clearFee(input: z.input<typeof key>): Promise<Result> {
  const { supabase } = await leaderDb();
  const parsed = key.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown fee." };
  const { error } = await supabase
    .from("fee_scouts")
    .update({ method: null, note: null, pay_status: null, entered_by: null, reported_at: null, confirmed_by: null, confirmed_at: null })
    .eq("season_id", parsed.data.seasonId)
    .eq("scout_id", parsed.data.scoutId);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

const adjustSchema = key.extend({
  waived: z.boolean(),
  waiveNote: z.string().trim().max(200),
  amount: z
    .string()
    .trim()
    .transform((s) => s.replace(/[$,\s]/g, ""))
    .refine((s) => s === "" || /^\d{1,4}(\.\d{1,2})?$/.test(s), "Enter the amount like 25 or 25.00.")
    .refine((s) => s === "" || Number(s) <= 1000, "The fee can be at most $1,000."),
});

/** Waive the fee (with a private note) or set a different amount for one scout. */
export async function adjustFee(input: z.input<typeof adjustSchema>): Promise<Result> {
  const { supabase } = await leaderDb();
  const parsed = adjustSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the amount." };
  const a = parsed.data;
  const ensured = await ensureRow(supabase, a.seasonId, a.scoutId);
  if (ensured.error) return oops(ensured.error);
  const { error } = await supabase
    .from("fee_scouts")
    .update({
      waived: a.waived,
      waive_note: a.waived ? a.waiveNote || null : null,
      amount_cents: a.waived || a.amount === "" ? null : Math.round(Number(a.amount) * 100),
    })
    .eq("season_id", a.seasonId)
    .eq("scout_id", a.scoutId);
  if (error?.message?.startsWith("Remove the payment")) return { ok: false, error: error.message };
  if (error) return oops(error);
  refresh();
  return { ok: true };
}
