"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireLeader } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { tripParts, troopToday } from "@/lib/format";
import { campParts } from "@/lib/camp";
import { firstError, str, type FormState } from "@/lib/validation";
import { isAdultsExport, parseScoutbookAdults, parseScoutbookRoster, parseSimpleList, type RosterAdult, type RosterScout } from "@/lib/roster";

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

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

const dollars = z
  .string()
  .trim()
  .transform((s) => s.replace(/[$,\s]/g, ""))
  .refine((s) => s === "" || /^\d{1,4}(\.\d{1,2})?$/.test(s), "Enter the cost like 45 or 45.50.")
  .transform((s) => (s === "" ? 0 : Math.round(Number(s) * 100)));

const optText = (max: number) => z.string().trim().max(max).transform((s) => s || null);
const optDate = z.string().trim().transform((s) => s || null).refine((s) => s === null || /^\d{4}-\d{2}-\d{2}$/.test(s), "Check the date.");

const optTime = z.string().trim().transform((s) => s || null).refine((s) => s === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(s), "Check the time.");
const optLink = z
  .string()
  .trim()
  .max(300, "That link is too long.")
  .transform((s) => s || null)
  .refine((s) => s === null || /^https:\/\/[^\s<>"]+$/.test(s), "The link should start with https://");

const eventSchema = z
  .object({
    title: z.string().trim().min(2, "Give the trip a name.").max(120),
    event_type: z.enum(["campout", "hike", "paddling", "service", "other", "camp"]),
    starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the start date."),
    ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the end date."),
    location: optText(200),
    meet_details: optText(500),
    free: z.boolean(),
    cost: dollars,
    outside: dollars.refine((c) => c <= 100000, "The cost can be at most $1,000."),
    outside_payee: optText(80),
    outside_url: optLink,
    starts_at: optTime,
    ends_at: optTime,
    signup_deadline: optDate,
    max_scouts: z.string().trim().transform((s) => (s ? Number(s) : null)).refine((n) => n === null || (Number.isInteger(n) && n > 0 && n < 500), "Spots must be a whole number."),
    what_to_bring: optText(2000),
    description: optText(2000),
    leader_in_charge: z.string().transform((s) => s || null).refine((s) => s === null || uuid.safeParse(s).success),
    guests_allowed: z.boolean(),
    status: z.enum(["draft", "open"]),
  })
  .refine((d) => d.ends_on >= d.starts_on, { message: "The trip can't end before it starts." })
  .refine((d) => !d.signup_deadline || d.signup_deadline <= d.ends_on, { message: "The sign-up deadline should be before the trip." })
  .refine((d) => d.event_type === "camp" || d.free || d.cost > 0 || d.outside > 0, { message: "Enter what the troop collects or what's paid somewhere else, or turn on Free." })
  .refine((d) => d.event_type === "camp" || d.free || !d.outside || d.outside_payee, { message: "Say where the other cost is paid, like \"At the box office\"." })
  .refine((d) => !d.ends_at || d.starts_at, { message: "Enter the start time too." })
  .refine((d) => !d.ends_at || !d.starts_at || d.ends_on > d.starts_on || d.ends_at > d.starts_at, { message: "The end time should be after the start time." });

const campSchema = z
  .object({
    deposit_cents: dollars,
    deposit_due: optDate,
    early_cents: dollars,
    early_by: optDate,
    regular_cents: dollars,
    tte_cents: dollars,
    badges_open_on: optDate,
    picks_due: optDate,
  })
  .refine((c) => c.early_cents > 0 || c.regular_cents > 0, { message: "Enter the camp price." })
  .refine((c) => !c.early_cents || !c.regular_cents || c.early_by, { message: "Enter the date for the early price." });

async function syncParts(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string, start: string, end: string, camp: boolean) {
  const want = (camp ? campParts : tripParts)(start, end);
  const { data: have } = await supabase.from("event_parts").select("id, label").eq("event_id", eventId);
  const existing = have ?? [];
  const drop = existing.filter((p) => !want.includes(p.label)).map((p) => p.id);
  if (drop.length) await supabase.from("event_parts").delete().in("id", drop);
  const rows = want.map((label, sort) => ({ label, sort, event_id: eventId }));
  for (const row of rows) {
    const found = existing.find((p) => p.label === row.label);
    if (found) await supabase.from("event_parts").update({ sort: row.sort }).eq("id", found.id);
    else await supabase.from("event_parts").insert(row);
  }
}

export async function saveEvent(_prev: FormState, fd: FormData): Promise<FormState> {
  const { me, supabase } = await leaderDb();
  const id = str(fd, "id");
  const parsed = eventSchema.safeParse({
    title: str(fd, "title"),
    event_type: str(fd, "event_type") || "campout",
    starts_on: str(fd, "starts_on"),
    ends_on: str(fd, "ends_on") || str(fd, "starts_on"),
    location: str(fd, "location"),
    meet_details: str(fd, "meet_details"),
    free: fd.get("free") === "on",
    cost: str(fd, "cost"),
    outside: str(fd, "outside"),
    outside_payee: str(fd, "outside_payee"),
    outside_url: str(fd, "outside_url"),
    starts_at: str(fd, "starts_at"),
    ends_at: str(fd, "ends_at"),
    signup_deadline: str(fd, "signup_deadline"),
    max_scouts: str(fd, "max_scouts"),
    what_to_bring: str(fd, "what_to_bring"),
    description: str(fd, "description"),
    leader_in_charge: str(fd, "leader_in_charge"),
    guests_allowed: fd.get("guests_allowed") === "on",
    status: fd.get("draft") === "on" ? "draft" : "open",
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { free, cost, outside, ...d } = parsed.data;
  const isCamp = d.event_type === "camp";
  // Camp fees are paid on the council's Parent Portal, so the troop collects nothing here.
  const noCost = free || isCamp;
  const row = {
    ...d,
    cost_cents: noCost ? 0 : cost,
    // A cost paid somewhere else (a ticket at the door, a council fee) is shown to parents only.
    outside_cents: noCost ? 0 : outside,
    outside_payee: noCost || !outside ? null : d.outside_payee,
    outside_url: noCost || !outside ? null : d.outside_url,
    max_scouts: isCamp ? null : d.max_scouts,
  };
  const camp = isCamp
    ? campSchema.safeParse({
        deposit_cents: str(fd, "deposit"),
        deposit_due: str(fd, "deposit_due"),
        early_cents: str(fd, "early"),
        early_by: str(fd, "early_by"),
        regular_cents: str(fd, "regular"),
        tte_cents: str(fd, "tte"),
        badges_open_on: str(fd, "badges_open_on"),
        picks_due: str(fd, "picks_due"),
      })
    : null;
  if (camp && !camp.success) return { error: firstError(camp.error) };

  let eventId = id;
  if (id) {
    if (!uuid.safeParse(id).success) return { error: "That event no longer exists." };
    const { data: current } = await supabase.from("events").select("status, event_type").eq("id", id).single();
    // Camps and trips split the days differently, so switching would wipe the leaders' sign-ups.
    if (current && (current.event_type === "camp") !== isCamp) {
      const { count } = await supabase.from("adult_signups").select("id", { count: "exact", head: true }).eq("event_id", id);
      if (count) {
        return { error: `Leaders have already signed up for days on this ${current.event_type === "camp" ? "camp" : "trip"}, so its type can't change to ${isCamp ? "Summer camp" : "a trip"}. Create a new event instead.` };
      }
    }
    // Editing never un-cancels an event; that's a separate, deliberate button.
    const status = current?.status === "cancelled" ? "cancelled" : row.status;
    const { error } = await supabase.from("events").update({ ...row, status }).eq("id", id);
    if (error) {
      console.error(error.message);
      return { error: "That didn't save. Try again." };
    }
  } else {
    const { data, error } = await supabase
      .from("events")
      .insert({ ...row, created_by: me.id, auto_archive: true })
      .select("id")
      .single();
    if (error || !data) return { error: "That didn't save. Try again." };
    eventId = data.id;
  }
  if (camp?.success) {
    const { error } = await supabase.from("camps").upsert({ event_id: eventId, ...camp.data }, { onConflict: "event_id" });
    if (error) {
      console.error(error.message);
      return { error: "The camp prices didn't save. Open Edit and try again." };
    }
    // Scouts already signed up (say, if this was a trip before) get their camp row and camp page link.
    const { data: going } = await supabase.from("registrations").select("id").eq("event_id", eventId).eq("status", "going");
    if (going?.length) {
      await supabase.from("camp_scouts").upsert(going.map((r) => ({ registration_id: r.id })), { onConflict: "registration_id", ignoreDuplicates: true });
    }
  }
  await syncParts(supabase, eventId, row.starts_on, row.ends_on, isCamp);
  revalidatePath("/leader", "layout");
  redirect(`/leader/events/${eventId}${id ? "" : "?new=1"}`);
}

export async function setEventState(eventId: string, op: "archive" | "reopen" | "cancel" | "restore" | "publish"): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(eventId).success) return { ok: false, error: "Unknown event." };
  const { data: e } = await supabase.from("events").select("ends_on").eq("id", eventId).single();
  if (!e) return { ok: false, error: "Unknown event." };
  const patch =
    op === "archive" ? { archived_at: new Date().toISOString() }
    : op === "reopen" ? { archived_at: null, auto_archive: e.ends_on >= troopToday() }
    : op === "cancel" ? { status: "cancelled" }
    : { status: "open" };
  const { error } = await supabase.from("events").update(patch).eq("id", eventId);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Scouts on a trip and payments
// ---------------------------------------------------------------------------

export async function addScoutsToEvent(eventId: string, scoutIds: string[], typedName: string): Promise<Result> {
  const { supabase } = await leaderDb();
  const parsed = z.object({ eventId: uuid, scoutIds: z.array(uuid).max(60), typedName: z.string().trim().max(80) }).safeParse({ eventId, scoutIds, typedName });
  if (!parsed.success) return { ok: false, error: "Choose who to add." };
  const p = parsed.data;
  for (const scoutId of p.scoutIds) {
    const { data: existing } = await supabase
      .from("registrations")
      .select("id, status")
      .eq("event_id", p.eventId)
      .eq("scout_id", scoutId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing?.status === "going") continue;
    const { error } = existing
      ? await supabase.from("registrations").update({ status: "going" }).eq("id", existing.id)
      : await supabase.from("registrations").insert({ event_id: p.eventId, scout_id: scoutId, source: "leader" });
    if (error) return oops(error);
  }
  if (p.typedName) {
    const { error } = await supabase.from("registrations").insert({ event_id: p.eventId, typed_name: p.typedName, source: "leader" });
    if (error) return oops(error);
  }
  refresh();
  return { ok: true };
}

export async function withdrawRegistration(registrationId: string): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(registrationId).success) return { ok: false, error: "Unknown sign-up." };
  const { error } = await supabase.from("registrations").update({ status: "withdrawn" }).eq("id", registrationId);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

/** How many family members are coming with this sign-up (0–10). Counted only, never charged. */
export async function setGuests(registrationId: string, guests: number): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(registrationId).success || !Number.isInteger(guests) || guests < 0 || guests > 10) return { ok: false, error: "Enter 0 to 10." };
  const { error } = await supabase.from("registrations").update({ guests }).eq("id", registrationId);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

export async function matchToScout(registrationId: string, scoutId: string): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(registrationId).success || !uuid.safeParse(scoutId).success) return { ok: false, error: "Choose a scout." };
  const { error } = await supabase.from("registrations").update({ scout_id: scoutId, typed_name: null }).eq("id", registrationId);
  if (error) return { ok: false, error: "That scout is already signed up for this trip." };
  refresh();
  return { ok: true };
}

const recordSchema = z.object({
  registrationId: uuid,
  method: z.enum(["venmo", "zelle", "cash", "check"]),
  amountCents: z.number().int().min(0).max(100000),
  note: z.string().trim().max(200),
});

/** A leader records a payment they took themselves. It counts as confirmed. */
export async function recordPayment(input: z.input<typeof recordSchema>): Promise<Result> {
  const { me, supabase } = await leaderDb();
  const parsed = recordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose how they paid." };
  const p = parsed.data;
  const now = new Date().toISOString();
  const { error } = await supabase.from("payments").upsert(
    {
      registration_id: p.registrationId,
      method: p.method,
      amount_cents: p.amountCents,
      note: p.note || null,
      status: "confirmed",
      entered_by: "leader",
      reported_at: now,
      confirmed_by: me.id,
      confirmed_at: now,
    },
    { onConflict: "registration_id" },
  );
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

export async function reviewPayment(paymentId: string, verdict: "confirmed" | "not_received" | "reported"): Promise<Result> {
  const { me, supabase } = await leaderDb();
  if (!uuid.safeParse(paymentId).success) return { ok: false, error: "Unknown payment." };
  const confirmed = verdict === "confirmed";
  const { error } = await supabase
    .from("payments")
    .update({ status: verdict, confirmed_by: confirmed ? me.id : null, confirmed_at: confirmed ? new Date().toISOString() : null })
    .eq("id", paymentId);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

export async function clearPayment(registrationId: string): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(registrationId).success) return { ok: false, error: "Unknown sign-up." };
  const { error } = await supabase.from("payments").delete().eq("registration_id", registrationId);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Adults
// ---------------------------------------------------------------------------

export async function saveMyParts(eventId: string, partIds: string[]): Promise<Result> {
  const { me } = await leaderDb();
  return saveLeaderParts(eventId, me.id, partIds);
}

/** Set which parts of an event a leader is going to. Admins can set them for any active leader. */
export async function saveLeaderParts(eventId: string, accountId: string, partIds: string[]): Promise<Result> {
  const { me, supabase } = await leaderDb();
  const parsed = z.object({ eventId: uuid, accountId: uuid, partIds: z.array(uuid).max(40) }).safeParse({ eventId, accountId, partIds });
  if (!parsed.success) return { ok: false, error: "Choose the parts of the trip." };
  if (accountId !== me.id) {
    if (me.role !== "admin") return { ok: false, error: "Only admins can change another leader's days." };
    // Anyone can be taken off; only active leaders can be signed up.
    if (partIds.length) {
      const { data: who } = await supabase.from("accounts").select("id").eq("id", accountId).eq("status", "active").maybeSingle();
      if (!who) return { ok: false, error: "That leader's account isn't active. You can only take them off." };
    }
  }
  if (partIds.length) {
    const { data: ok } = await supabase.from("event_parts").select("id").eq("event_id", eventId).in("id", partIds);
    if ((ok ?? []).length !== new Set(partIds).size) return { ok: false, error: "Try that again." };
  }
  const { data: existing } = await supabase
    .from("adult_signups")
    .select("id")
    .eq("event_id", eventId)
    .eq("account_id", accountId)
    .maybeSingle();
  if (partIds.length === 0) {
    if (existing) {
      const { error } = await supabase.from("adult_signups").delete().eq("id", existing.id);
      if (error) return oops(error);
    }
    refresh();
    return { ok: true };
  }
  let signupId = existing?.id as string | undefined;
  if (!signupId) {
    const { data, error } = await supabase.from("adult_signups").insert({ event_id: eventId, account_id: accountId }).select("id").single();
    if (error || !data) return oops(error);
    signupId = data.id;
  }
  const del = await supabase.from("adult_signup_parts").delete().eq("adult_signup_id", signupId);
  if (del.error) return oops(del.error);
  const { error } = await supabase
    .from("adult_signup_parts")
    .insert([...new Set(partIds)].map((event_part_id) => ({ adult_signup_id: signupId, event_part_id })));
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Summer camp: portal links and payment ticks
// ---------------------------------------------------------------------------

const campScoutSchema = z.object({
  registrationId: uuid,
  portal_url: z
    .string()
    .trim()
    .max(300, "That link is too long.")
    .transform((s) => s || null)
    .refine((s) => s === null || /^https:\/\/[^\s<>"]+$/.test(s), "Paste the full link, starting with https://")
    .optional(),
  link_sent: z.boolean().optional(),
  deposit_paid: z.boolean().optional(),
  paid_in_full: z.boolean().optional(),
  trail_to_eagle: z.boolean().optional(),
  note: z.string().trim().max(200).transform((s) => s || null).optional(),
});

/** Saves one scout's camp record. Ticks are stored as the date they were ticked. */
export async function saveCampScout(input: z.input<typeof campScoutSchema>): Promise<Result> {
  const { supabase } = await leaderDb();
  const parsed = campScoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const p = parsed.data;
  const { data: reg } = await supabase
    .from("registrations")
    .select("id, events!inner(event_type)")
    .eq("id", p.registrationId)
    .eq("events.event_type", "camp")
    .maybeSingle();
  if (!reg) return { ok: false, error: "That scout isn't signed up for a camp." };
  const { data: cur } = await supabase
    .from("camp_scouts")
    .select("link_sent_on, deposit_paid_on, paid_in_full_on")
    .eq("registration_id", p.registrationId)
    .maybeSingle();
  const today = troopToday();
  const tick = (on: boolean | undefined, was: string | null | undefined) => (on === undefined ? undefined : on ? was ?? today : null);
  const patch: Record<string, unknown> = { registration_id: p.registrationId };
  if (p.portal_url !== undefined) patch.portal_url = p.portal_url;
  if (p.note !== undefined) patch.note = p.note;
  if (p.trail_to_eagle !== undefined) patch.trail_to_eagle = p.trail_to_eagle;
  const sent = tick(p.link_sent, cur?.link_sent_on);
  if (sent !== undefined) patch.link_sent_on = sent;
  let deposit = tick(p.deposit_paid, cur?.deposit_paid_on);
  const full = tick(p.paid_in_full, cur?.paid_in_full_on);
  // Paid in full means the deposit is paid too.
  if (full && !(deposit ?? cur?.deposit_paid_on)) deposit = full;
  if (deposit !== undefined) patch.deposit_paid_on = deposit;
  if (full !== undefined) patch.paid_in_full_on = full;
  if (p.deposit_paid === false && cur?.paid_in_full_on && p.paid_in_full === undefined) patch.paid_in_full_on = null;
  const { error } = await supabase.from("camp_scouts").upsert(patch, { onConflict: "registration_id" });
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Scouts (troop list)
// ---------------------------------------------------------------------------

const scoutSchema = z.object({
  first_name: z.string().trim().min(1, "Enter a first name.").max(60),
  last_name: z.string().trim().min(1, "Enter a last name.").max(60),
  patrol: z.string().trim().max(40).transform((s) => s || null),
});

export async function saveScout(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await leaderDb();
  const parsed = scoutSchema.safeParse({ first_name: str(fd, "first_name"), last_name: str(fd, "last_name"), patrol: str(fd, "patrol") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const id = str(fd, "id");
  const { error } = id
    ? await supabase.from("scouts").update(parsed.data).eq("id", id)
    : await supabase.from("scouts").insert(parsed.data);
  if (error) return { error: "That didn't save. Try again." };
  refresh();
  return { ok: true, message: `${parsed.data.first_name} ${parsed.data.last_name} saved.` };
}

export async function setScoutActive(scoutId: string, active: boolean): Promise<Result> {
  const { supabase } = await leaderDb();
  if (!uuid.safeParse(scoutId).success) return { ok: false, error: "Unknown scout." };
  const { error } = await supabase.from("scouts").update({ active }).eq("id", scoutId);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}

/**
 * Add scouts from a Scoutbook roster export (uploaded file) or pasted "First, Last, Patrol" lines.
 * Scouts already on the list are matched by member ID, then by name, and left as they are.
 */
/**
 * Make the Leaders tab match a roster file. A file without phones or emails (the adults export)
 * keeps the ones already saved, and a shortened position list keeps the fuller one already saved.
 * Returns how many leaders were saved, or an error message.
 */
async function syncAdults(supabase: Awaited<ReturnType<typeof leaderDb>>["supabase"], adults: RosterAdult[]): Promise<number | string> {
  const unique = [...new Map(adults.map((a) => [a.member_id, a])).values()];
  const { data: saved, error: readError } = await supabase.from("adults").select("member_id, positions, phone, email");
  if (readError) return "read failed";
  const prev = new Map((saved ?? []).map((a) => [a.member_id, a]));
  const now = new Date().toISOString();
  // Phones aren't kept: the Leaders tab offers email only.
  const rows = unique.map(({ positionsCut, ...a }) => {
    const old = prev.get(a.member_id);
    // Only a cut-off position list (Scoutbook's adults export) keeps the fuller one already saved.
    const had = old?.positions?.split(", ") ?? [];
    const keepOld = !!positionsCut && !!old?.positions && (a.positions ?? "").split(", ").every((p) => had.includes(p));
    return { ...a, positions: keepOld ? old!.positions : a.positions, phone: null, email: a.email ?? old?.email ?? null, updated_at: now };
  });
  const { error } = await supabase.from("adults").upsert(rows, { onConflict: "member_id" });
  if (error) return "save failed";
  const keep = unique.map((a) => a.member_id);
  const { error: delError } = await supabase.from("adults").delete().not("member_id", "in", `(${keep.join(",")})`);
  if (delError) return "delete failed";
  return unique.length;
}

/** Leaders tab: the adults from a Scoutbook roster or adults export. Parents are left out. */
export async function importLeaders(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await leaderDb();
  const read = await importText(fd);
  if ("error" in read) return read;
  const adults = parseScoutbookAdults(read.text);
  if (!adults) {
    return parseScoutbookRoster(read.text)
      ? { error: "That file has scouts only. Open the Scouts tab and import it there." }
      : { error: "No leaders found. Choose Scoutbook's adults export or the Unit Roster Lite report (CSV)." };
  }
  if (adults.length === 0) return { error: "No leaders found in that file. Adults whose only position is Parent are left out." };
  const synced = await syncAdults(supabase, adults);
  if (typeof synced === "string") return { error: "That didn't save. Try again." };
  refresh();
  return { ok: true, message: `Leader list updated: ${synced} leader${synced === 1 ? "" : "s"}. Parents are left out.` };
}

/** The uploaded roster file (or pasted text), checked to be a CSV. */
async function importText(fd: FormData): Promise<{ text: string } | { error: string }> {
  const file = fd.get("file");
  let text = str(fd, "rows");
  if (file instanceof File && file.size > 0) {
    if (file.size > 500_000) return { error: "That file is too big. Use the Scoutbook roster export (CSV)." };
    text = await file.text();
    // Spreadsheet (.xlsx) and PDF files aren't text: refuse them rather than read junk as names.
    if (!/\.(csv|txt)$/i.test(file.name) || /[\u0000\uFFFD]/.test(text)) {
      return { error: "Choose the CSV version of the file. In Scoutbook, export it as CSV." };
    }
  }
  return { text: text.slice(0, 500_000) };
}

export async function importScouts(_prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await leaderDb();
  const read = await importText(fd);
  if ("error" in read) return read;
  const text = read.text;
  if (isAdultsExport(text)) return { error: "That's the adults list. Open the Leaders tab and import it there." };

  const roster = parseScoutbookRoster(text);
  const incoming = (roster ?? parseSimpleList(text)).filter((r) => scoutSchema.safeParse({ ...r, patrol: r.patrol ?? "" }).success);
  if (incoming.length === 0) {
    return { error: roster ? "No scouts found in that file's Youth Members list." : "No scouts found. Upload the Scoutbook roster CSV, or put one scout per line: First, Last, Patrol." };
  }

  const { data: existing, error: readError } = await supabase.from("scouts").select("id, first_name, last_name, member_id, active");
  if (readError) return { error: "That didn't save. Try again." };
  const all = existing ?? [];
  const byId = new Map(all.filter((s) => s.member_id).map((s) => [s.member_id as string, s]));
  const nameKey = (s: { first_name: string; last_name: string }) => `${s.first_name} ${s.last_name}`.toLowerCase();
  const unclaimedByName = new Map<string, typeof all>();
  for (const s of all.filter((s) => !s.member_id)) unclaimedByName.set(nameKey(s), [...(unclaimedByName.get(nameKey(s)) ?? []), s]);

  const matched = new Set<string>();
  const inserts: RosterScout[] = [];
  const idUpdates: { id: string; member_id: string }[] = [];
  const lastNames: { id: string; last_name: string }[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const unsure: string[] = [];
  const held = new Set<string>();
  for (const r of incoming) {
    if (r.member_id) {
      if (seenIds.has(r.member_id)) continue;
      seenIds.add(r.member_id);
    } else {
      if (seenNames.has(nameKey(r))) continue;
      seenNames.add(nameKey(r));
    }
    const hit = r.member_id ? byId.get(r.member_id) : undefined;
    if (hit) {
      matched.add(hit.id);
      // A fuller export fills in a last name that so far was only an initial ("A" → "Alvarez").
      if (hit.last_name.length === 1 && r.last_name.length > 1 && r.last_name[0].toLowerCase() === hit.last_name.toLowerCase()) {
        lastNames.push({ id: hit.id, last_name: r.last_name });
      }
      continue;
    }
    const byName = unclaimedByName.get(nameKey(r))?.shift();
    if (byName) {
      matched.add(byName.id);
      if (r.member_id) idUpdates.push({ id: byName.id, member_id: r.member_id });
      continue;
    }
    // "Tyler Jones" in a full export is "Tyler J" from the Lite one: same first name, last initial only.
    if (r.last_name.length > 1) {
      const initial = all.filter(
        (s) => !matched.has(s.id) && s.last_name.length === 1 &&
          s.first_name.toLowerCase() === r.first_name.toLowerCase() &&
          s.last_name.toLowerCase() === r.last_name[0].toLowerCase() &&
          (!s.member_id || !r.member_id || s.member_id === r.member_id),
      );
      if (initial.length === 1) {
        matched.add(initial[0].id);
        lastNames.push({ id: initial[0].id, last_name: r.last_name });
        if (r.member_id && !initial[0].member_id) idUpdates.push({ id: initial[0].id, member_id: r.member_id });
        continue;
      }
      if (initial.length > 1) {
        // Two scouts share that first name and initial, and the file has no member ID to tell them apart.
        // Keep them out of the optional cleanup below, so they aren't marked inactive.
        initial.forEach((s) => held.add(s.id));
        unsure.push(`${r.first_name} ${r.last_name}`);
        continue;
      }
    }
    inserts.push(r);
  }

  for (const u of idUpdates) {
    const { error } = await supabase.from("scouts").update({ member_id: u.member_id }).eq("id", u.id);
    if (error) return { error: "That didn't save. Try again." };
  }
  for (const u of lastNames) {
    const { error } = await supabase.from("scouts").update({ last_name: u.last_name }).eq("id", u.id);
    if (error) return { error: "That didn't save. Try again." };
  }
  if (inserts.length) {
    const { error } = await supabase.from("scouts").insert(inserts);
    if (error) return { error: "That didn't save. Try again." };
  }

  // Optional yearly cleanup: anyone active who isn't in this Scoutbook roster becomes inactive.
  let retired = 0;
  if (roster && fd.get("retire_missing") === "on") {
    const gone = all.filter((s) => s.active && !matched.has(s.id) && !held.has(s.id)).map((s) => s.id);
    if (gone.length) {
      const { error } = await supabase.from("scouts").update({ active: false }).in("id", gone);
      if (error) return { error: "Scouts were added, but marking the others inactive didn't work. Try again." };
      retired = gone.length;
    }
  }

  refresh();
  const plural = (n: number) => (n === 1 ? "" : "s");
  const parts = [`Added ${inserts.length} scout${plural(inserts.length)}.`];
  if (matched.size) parts.push(`${matched.size} already on the list.`);
  if (lastNames.length) parts.push(`Filled in ${lastNames.length} last name${plural(lastNames.length)}.`);
  if (unsure.length) parts.push(`Couldn't tell apart ${unsure.join(", ")}: tap each one below to fix the last name.`);
  if (retired) parts.push(`Marked ${retired} not in the roster as inactive.`);
  return { ok: true, message: parts.join(" ") };
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function saveTroopSettings(_prev: FormState, fd: FormData): Promise<FormState> {
  const { me, supabase } = await leaderDb();
  // Where parents send money: admins only (the database enforces this too).
  if (me.role !== "admin") return { error: "Only an admin can change the troop payment accounts." };
  const parsed = z
    .object({
      venmo_username: z.string().trim().transform((s) => s.replace(/^@/, "")).refine((s) => s === "" || /^[A-Za-z0-9_-]{3,40}$/.test(s), "A Venmo username is letters, numbers, - or _."),
      zelle_contact: z.string().trim().max(120),
    })
    .safeParse({ venmo_username: str(fd, "venmo_username"), zelle_contact: str(fd, "zelle_contact") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { data: before } = await supabase.from("settings").select("venmo_username, zelle_contact").eq("id", 1).single();
  if (before && before.venmo_username === parsed.data.venmo_username && before.zelle_contact === parsed.data.zelle_contact) {
    return { ok: true, message: "No changes to save." };
  }
  const { error } = await supabase.from("settings").update({ ...parsed.data, updated_at: new Date().toISOString() }).eq("id", 1);
  if (error) return { error: "That didn't save. Try again." };
  const { data: admins } = await supabase.from("accounts").select("email").eq("role", "admin").eq("status", "active");
  const to = (admins ?? []).map((a) => a.email as string).filter(Boolean);
  after(() => alertAdminsOfPaymentChange(to, me.name, me.email, before, parsed.data).catch((e) => console.error("payment change alert failed", e)));
  refresh();
  return { ok: true, message: "Payment details saved. All admins get an email about the change." };
}

type PaymentAccounts = { venmo_username: string; zelle_contact: string };

/** A change to where parents send money is the thing a scammer would try, so every admin hears about it. */
async function alertAdminsOfPaymentChange(to: string[], byName: string, byEmail: string, before: PaymentAccounts | null, now: PaymentAccounts) {
  if (!to.length) return;
  const show = (v: string | undefined, prefix = "") => (v ? prefix + v : "(none)");
  const when = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }).format(new Date());
  const text = [
    `${byName} (${byEmail}) changed where parents send trip payments on ${when}.`,
    "",
    `Venmo: ${show(before?.venmo_username, "@")} → ${show(now.venmo_username, "@")}`,
    `Zelle: ${show(before?.zelle_contact)} → ${show(now.zelle_contact)}`,
    "",
    "If you expected this, there's nothing to do.",
    `If not, sign in and change it back right away: ${env.siteUrl}/leader/settings`,
    "Then reset that admin's password from the Admin page.",
  ].join("\n");
  await sendEmail(to, "Troop 61: payment accounts changed", text);
}

export async function saveProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const { me, supabase } = await leaderDb();
  const parsed = z
    .object({ name: z.string().trim().min(2, "Enter your name.").max(100), phone: z.string().trim().max(30).transform((s) => s || null) })
    .safeParse({ name: str(fd, "name"), phone: str(fd, "phone") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { error } = await supabase.from("accounts").update(parsed.data).eq("id", me.id);
  if (error) return { error: "That didn't save. Try again." };
  refresh();
  return { ok: true, message: "Saved." };
}

export async function newCalendarLink(): Promise<Result> {
  const { supabase } = await leaderDb();
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const token = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  const { error } = await supabase.from("settings").update({ calendar_token: token }).eq("id", 1);
  if (error) return oops(error);
  refresh();
  return { ok: true };
}
