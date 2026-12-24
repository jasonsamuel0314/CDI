import "server-only";
import { createServiceClient } from "@/lib/supabase/server";

/**
 * Five wrong passwords for one email blocks that email for 15 minutes (counted in the
 * database). Every sign-in reaches Supabase from this server, so Supabase's own limit
 * per address can't single out one guesser.
 */
export const TOO_MANY_TRIES = "Too many tries. Wait 15 minutes or reset your password.";

export async function loginBlocked(email: string): Promise<boolean> {
  const { data, error } = await createServiceClient().rpc("login_blocked", { p_email: email });
  // If the check itself fails, let leaders still sign in; Supabase's own limits still apply.
  if (error) {
    console.error("login_blocked:", error.message);
    return false;
  }
  return data === true;
}

export async function noteLogin(email: string, ok: boolean): Promise<void> {
  const { error } = await createServiceClient().rpc("note_login", { p_email: email, p_ok: ok });
  if (error) console.error("note_login:", error.message);
}
