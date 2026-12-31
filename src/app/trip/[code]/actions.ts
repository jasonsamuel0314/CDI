"use server";
import { after } from "next/server";
import { z } from "zod";
import { asEmail, sendSignupEmail } from "@/lib/signup-email";
import { createPublicClient } from "@/lib/supabase/server";
import type { OpenEvent, PublicEvent, SignupResult } from "./types";

const uuid = z.string().uuid();
const signupSchema = z.object({
  code: z.string().min(4).max(40),
  scoutIds: z.array(uuid).max(6),
  typedName: z.string().trim().max(80).optional().default(""),
  parentName: z.string().trim().max(80).optional().default(""),
  parentContact: z.string().trim().max(120).optional().default(""),
  guests: z.number().int().min(0).max(10).optional().default(0),
  leaderId: z.string().regex(/^[0-9a-f]{24}$/).nullable().optional().default(null),
});

function friendly(message: string | undefined): string {
  if (!message) return "Something went wrong. Please try again.";
  // Messages raised on purpose by the database are already written for parents.
  if (/^[A-Z][^]*[.!]$/.test(message) && message.length < 120) return message;
  return "Something went wrong. Please try again.";
}

/** Leader names for the "I'm a leader and I'm going" list on the sign-up page. */
export async function tripLeaders(code: string): Promise<{ id: string; name: string }[]> {
  if (!z.string().min(4).max(40).safeParse(code).success) return [];
  const { data } = await createPublicClient().rpc("public_trip_leaders", { p_code: code });
  return Array.isArray(data) ? data : [];
}

export async function signUpScouts(input: z.input<typeof signupSchema>): Promise<SignupResult> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the form and try again." };
  const { code, scoutIds, typedName, parentName, parentContact, guests, leaderId } = parsed.data;
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("public_signup", {
    p_code: code,
    p_scout_ids: scoutIds,
    p_typed_name: typedName || null,
    p_parent_name: parentName || null,
    p_parent_contact: parentContact || null,
    p_guests: guests,
    p_leader: leaderId,
  });
  if (error || !data) return { ok: false, error: friendly(error?.message) };
  const email = asEmail(parentContact);
  const newCount: number = data.new_count ?? data.registration_ids.length;
  // Email only when a scout from the troop list was newly signed up. A typed-in name alone never
  // sends one, so the form can't be looped to mail any address: each email needs a roster scout
  // who wasn't already going, and that sign-up shows up for leaders.
  const newRosterScouts = newCount - (typedName.trim() ? 1 : 0);
  if (email && scoutIds.length > 0 && newRosterScouts > 0) {
    // Only names from the troop list go in the email: a typed-in name is free text.
    const typed = typedName.trim().toLowerCase();
    const names = (data.names as string[]).filter((n) => !typed || n.trim().toLowerCase() !== typed);
    after(async () => {
      try {
        const { data: ev } = await createPublicClient().rpc("public_event", { p_code: code });
        const found = ev as PublicEvent | null;
        if (!found || found.state === "ended" || found.state === "cancelled") return;
        await sendSignupEmail(email, code, found as OpenEvent, names, data.amount_cents, data.guests ?? 0);
      } catch (err) {
        console.error("Sign-up email not sent:", err instanceof Error ? err.message : err);
      }
    });
  }
  return { ok: true, registrationIds: data.registration_ids, names: data.names, amountCents: data.amount_cents, newCount: data.new_count ?? data.registration_ids.length, payIds: data.pay_ids ?? data.registration_ids, guests: data.guests ?? 0, guestsUpdated: data.guests_updated === true, guestsExisting: data.guests_existing ?? 0, leaderName: data.leader_name ?? null };
}

const reportSchema = z.object({
  code: z.string().min(4).max(40),
  registrationIds: z.array(uuid).max(6).default([]),
  scoutIds: z.array(uuid).max(6).default([]),
  method: z.enum(["venmo", "zelle", "cash", "check"]),
  note: z.string().trim().max(200).optional().default(""),
});

export async function reportPayment(
  input: z.input<typeof reportSchema>,
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please choose how you paid." };
  const { code, registrationIds, scoutIds, method, note } = parsed.data;
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("public_report_payment", {
    p_code: code,
    p_registration_ids: registrationIds,
    p_scout_ids: scoutIds,
    p_method: method,
    p_note: note || null,
  });
  if (error) return { ok: false, error: friendly(error.message) };
  return { ok: true, count: data ?? 0 };
}
