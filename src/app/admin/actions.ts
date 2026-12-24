"use server";

import { z } from "zod";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { isUnlocked, lock, unlock } from "@/lib/admin-lock";
import { createClient, createPublicClient, createServiceClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { isArchived, type EventRow } from "@/lib/trips";
import { runBackup } from "@/lib/backup";
import { TOO_MANY_TRIES, loginBlocked, noteLogin } from "@/lib/login-limit";
import { str, type FormState } from "@/lib/validation";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const uuid = z.string().uuid();

/** Every admin action: must be an admin, and the admin area must be unlocked. */
async function adminDb() {
  const me = await requireAdmin();
  if (!(await isUnlocked(me.id))) redirect("/admin");
  return { me, supabase: await createClient() };
}

export async function unlockAdmin(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const password = str(fd, "password");
  if (!password) return { error: "Enter your password." };
  if (await loginBlocked(me.email)) return { error: TOO_MANY_TRIES };
  // Check the password with a throwaway client so the current sign-in isn't touched.
  const { error } = await createPublicClient().auth.signInWithPassword({ email: me.email, password });
  if (error) {
    if (/invalid/i.test(error.message)) await noteLogin(me.email, false);
    return { error: "That password isn't right." };
  }
  await noteLogin(me.email, true);
  await unlock(me.id);
  redirect("/admin");
}

export async function lockAdmin(): Promise<void> {
  await lock();
  redirect("/leader/settings");
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

export async function setAccount(accountId: string, patch: { status?: "active" | "disabled"; role?: "leader" | "admin" }): Promise<Result> {
  const { me, supabase } = await adminDb();
  if (!uuid.safeParse(accountId).success) return { ok: false, error: "Unknown account." };
  if (accountId === me.id) return { ok: false, error: "You can't change your own access. Ask another admin." };
  const row: Record<string, unknown> = {};
  if (patch.status) {
    row.status = patch.status;
    if (patch.status === "active") Object.assign(row, { approved_by: me.id, approved_at: new Date().toISOString() });
  }
  if (patch.role) row.role = patch.role;
  const { error } = await supabase.from("accounts").update(row).eq("id", accountId);
  if (error) return { ok: false, error: "That didn't save. Try again." };
  refresh();
  return { ok: true };
}

/** Decline a pending request: removes the sign-in entirely. */
export async function declineAccount(accountId: string): Promise<Result> {
  const { me, supabase } = await adminDb();
  if (!uuid.safeParse(accountId).success || accountId === me.id) return { ok: false, error: "Unknown account." };
  const { data } = await supabase.from("accounts").select("status").eq("id", accountId).single();
  if (data?.status !== "pending") return { ok: false, error: "Only pending requests can be declined. Turn the account off instead." };
  const { error } = await createServiceClient().auth.admin.deleteUser(accountId);
  if (error) return { ok: false, error: "That didn't work. Try again." };
  refresh();
  return { ok: true };
}

/** A one-time link that lets the person choose a new password. Works in any browser for 24 hours. */
export async function makeResetLink(accountId: string): Promise<Result<{ link: string; email: string }>> {
  const { supabase } = await adminDb();
  if (!uuid.safeParse(accountId).success) return { ok: false, error: "Unknown account." };
  const { data: acct } = await supabase.from("accounts").select("email").eq("id", accountId).single();
  if (!acct) return { ok: false, error: "Unknown account." };
  const { data, error } = await createServiceClient().auth.admin.generateLink({ type: "recovery", email: acct.email });
  if (error || !data.properties?.hashed_token) return { ok: false, error: "Couldn't make a link. Try again." };
  const link = `${env.siteUrl}/auth/confirm?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=recovery`;
  return { ok: true, link, email: acct.email };
}

export async function emailResetLink(accountId: string): Promise<Result> {
  const { supabase } = await adminDb();
  if (!uuid.safeParse(accountId).success) return { ok: false, error: "Unknown account." };
  const { data: acct } = await supabase.from("accounts").select("email").eq("id", accountId).single();
  if (!acct) return { ok: false, error: "Unknown account." };
  const { error } = await createPublicClient().auth.resetPasswordForEmail(acct.email, { redirectTo: `${env.siteUrl}/reset` });
  if (error) return { ok: false, error: "The email didn't send. Copy the link and text it instead." };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Archived trips
// ---------------------------------------------------------------------------

export async function deleteArchivedEvents(ids: string[], confirmText: string): Promise<Result<{ deleted: number }>> {
  const { supabase } = await adminDb();
  const parsed = z.array(uuid).min(1).max(500).safeParse(ids);
  if (!parsed.success) return { ok: false, error: "Choose the trips to delete." };
  if (confirmText.trim() !== "DELETE") return { ok: false, error: "Type DELETE to confirm." };
  const { data } = await supabase.from("events").select("id, archived_at, auto_archive, ends_on").in("id", parsed.data);
  const allowed = ((data ?? []) as Pick<EventRow, "id" | "archived_at" | "auto_archive" | "ends_on">[]).filter(isArchived).map((e) => e.id);
  if (allowed.length === 0) return { ok: false, error: "Only archived trips can be deleted." };
  const { error, count } = await supabase.from("events").delete({ count: "exact" }).in("id", allowed);
  if (error) return { ok: false, error: "That didn't work. Try again." };
  refresh();
  return { ok: true, deleted: count ?? allowed.length };
}

// ---------------------------------------------------------------------------
// Backups
// ---------------------------------------------------------------------------

export async function backupNow(): Promise<Result<{ message: string }>> {
  await adminDb();
  const res = await runBackup("manual");
  refresh();
  return res.ok ? { ok: true, message: res.message } : { ok: false, error: res.message };
}
