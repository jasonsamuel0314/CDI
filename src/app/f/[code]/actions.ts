"use server";

import { z } from "zod";
import { createPublicClient } from "@/lib/supabase/server";

const uuid = z.string().uuid();
const code = z.string().regex(/^[A-Za-z0-9]{4,40}$/);

/** done covers both paid and waived: parents can't tell them apart, on purpose. */
export type ParentFeeState = "done" | "reported" | "due" | "overdue";
export type ParentFeeStatus = { id: string; state: ParentFeeState; amount_cents: number };

function friendly(message: string | undefined): string {
  if (!message) return "Something went wrong. Please try again.";
  // Messages raised on purpose by the database are already written for parents.
  if (/^[A-Z][^]*[.!]$/.test(message) && message.length < 120) return message;
  return "Something went wrong. Please try again.";
}

const statusSchema = z.object({ code, scoutIds: z.array(uuid).min(1).max(6) });

export async function feeStatus(input: z.input<typeof statusSchema>): Promise<{ ok: true; statuses: ParentFeeStatus[] } | { ok: false; error: string }> {
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Tap your scout first." };
  const { data, error } = await createPublicClient().rpc("public_fee_status", { p_code: parsed.data.code, p_scout_ids: parsed.data.scoutIds });
  if (error) return { ok: false, error: friendly(error.message) };
  return { ok: true, statuses: (data as ParentFeeStatus[] | null) ?? [] };
}

const reportSchema = z.object({
  code,
  scoutIds: z.array(uuid).min(1).max(6),
  method: z.enum(["venmo", "zelle", "cash", "check"]),
  note: z.string().trim().max(200).optional().default(""),
});

export async function reportFee(input: z.input<typeof reportSchema>): Promise<{ ok: true; count: number; amountCents: number } | { ok: false; error: string }> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please choose how you paid." };
  const { code: c, scoutIds, method, note } = parsed.data;
  const { data, error } = await createPublicClient().rpc("public_fee_report", { p_code: c, p_scout_ids: scoutIds, p_method: method, p_note: note || null });
  if (error) return { ok: false, error: friendly(error.message) };
  const d = (data ?? {}) as { count?: number; amount_cents?: number };
  return { ok: true, count: d.count ?? 0, amountCents: d.amount_cents ?? 0 };
}
