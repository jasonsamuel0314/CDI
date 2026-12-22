"use server";
import { z } from "zod";
import { createPublicClient } from "@/lib/supabase/server";
import type { SignupResult } from "./types";

const uuid = z.string().uuid();
const signupSchema = z.object({
  code: z.string().min(4).max(40),
  scoutIds: z.array(uuid).max(6),
  typedName: z.string().trim().max(80).optional().default(""),
  parentName: z.string().trim().max(80).optional().default(""),
  parentContact: z.string().trim().max(120).optional().default(""),
});

function friendly(message: string | undefined): string {
  if (!message) return "Something went wrong. Please try again.";
  // Messages raised on purpose by the database are already written for parents.
  if (/^[A-Z][^]*[.!]$/.test(message) && message.length < 120) return message;
  return "Something went wrong. Please try again.";
}

export async function signUpScouts(input: z.input<typeof signupSchema>): Promise<SignupResult> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the form and try again." };
  const { code, scoutIds, typedName, parentName, parentContact } = parsed.data;
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("public_signup", {
    p_code: code,
    p_scout_ids: scoutIds,
    p_typed_name: typedName || null,
    p_parent_name: parentName || null,
    p_parent_contact: parentContact || null,
  });
  if (error || !data) return { ok: false, error: friendly(error?.message) };
  return { ok: true, registrationIds: data.registration_ids, names: data.names, amountCents: data.amount_cents, newCount: data.new_count ?? data.registration_ids.length, payIds: data.pay_ids ?? data.registration_ids };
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
