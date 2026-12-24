import "server-only";
import { headers } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";

/**
 * Wrong-password limit, counted in the database by email and the visitor's address (hashed
 * there). Every sign-in reaches Supabase from this server, so Supabase's own limit per address
 * can't single out one guesser.
 */
export const TOO_MANY_TRIES = "Too many tries. Wait 15 minutes or reset your password.";

/** The visitor's address. On Vercel, x-forwarded-for is set by Vercel and can't be faked. */
async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64);
}

/** Counts this try before the password is checked. False means too many tries: don't check it. */
export async function beginLogin(email: string): Promise<boolean> {
  const { data, error } = await createServiceClient().rpc("login_begin", { p_email: email, p_ip: await clientIp() });
  // If the check itself fails, let leaders still sign in; Supabase's own limits still apply.
  if (error) {
    console.error("login_begin:", error.message);
    return true;
  }
  return data === true;
}

/** After the right password: forget that email's wrong tries. */
export async function loginSucceeded(email: string): Promise<void> {
  const { error } = await createServiceClient().rpc("login_ok", { p_email: email });
  if (error) console.error("login_ok:", error.message);
}
