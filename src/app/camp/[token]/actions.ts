"use server";

import { z } from "zod";
import { createPublicClient } from "@/lib/supabase/server";
import type { FamilyCamp } from "./types";

const token = z.string().regex(/^[A-Za-z0-9]{24,64}$/);
const uuid = z.string().uuid();

type Res = { ok: true; camp: FamilyCamp } | { ok: false; error: string };

function friendly(message: string | undefined): string {
  // Messages raised on purpose by the database are already written for parents.
  if (message && /^[A-Z][^]*[.!]$/.test(message) && message.length < 200 && !/violates|constraint|permission/i.test(message)) return message;
  if (message) console.error(message);
  return "That didn't save. Please try again.";
}

export async function familyPick(t: string, offeringId: string): Promise<Res> {
  if (!token.safeParse(t).success || !uuid.safeParse(offeringId).success) return { ok: false, error: "Please try again." };
  const { data, error } = await createPublicClient().rpc("public_camp_pick", { p_token: t, p_offering: offeringId });
  if (error || !data) return { ok: false, error: friendly(error?.message) };
  return { ok: true, camp: data as FamilyCamp };
}

export async function familyUnpick(t: string, pickId: string): Promise<Res> {
  if (!token.safeParse(t).success || !uuid.safeParse(pickId).success) return { ok: false, error: "Please try again." };
  const { data, error } = await createPublicClient().rpc("public_camp_unpick", { p_token: t, p_pick: pickId });
  if (error || !data) return { ok: false, error: friendly(error?.message) };
  return { ok: true, camp: data as FamilyCamp };
}
