import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Account = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  member_id: string | null;
  role: "leader" | "admin";
  status: "pending" | "active" | "disabled";
};

/** The signed-in person's account, or null. Cached for the duration of one request. */
export const getAccount = cache(async (): Promise<Account | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const { data } = await supabase
    .from("accounts")
    .select("id, name, email, phone, member_id, role, status")
    .eq("id", userId)
    .maybeSingle();
  return (data as Account | null) ?? null;
});

/** Use at the top of every leader page and action. */
export async function requireLeader(): Promise<Account> {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.status !== "active") redirect("/pending");
  return account;
}

export async function requireAdmin(): Promise<Account> {
  const account = await requireLeader();
  if (account.role !== "admin") redirect("/leader");
  return account;
}
