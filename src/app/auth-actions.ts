"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { TOO_MANY_TRIES, beginLogin, loginSucceeded } from "@/lib/login-limit";
import { email, firstError, password, str, type FormState } from "@/lib/validation";

export async function signIn(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password.") }).safeParse({
    email: str(fd, "email"),
    password: str(fd, "password"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  if (!(await beginLogin(parsed.data.email))) return { error: TOO_MANY_TRIES };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  // Only a wrong password counts; anything else (such as "confirm your email") means it was right.
  if (!error || !/invalid/i.test(error.message)) await loginSucceeded(parsed.data.email);
  if (error) {
    if (/confirm/i.test(error.message))
      return { error: "Please confirm your email first. Look for the email we sent when you registered." };
    return { error: "That email and password don't match. Try again or reset your password." };
  }
  const next = str(fd, "next");
  redirect(next.startsWith("/leader") || next.startsWith("/admin") ? next : "/leader");
}

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name.").max(100),
    email,
    phone: z.string().trim().max(30).optional(),
    memberId: z
      .string()
      .transform((s) => s.replace(/\D/g, ""))
      .refine((s) => /^\d{5,12}$/.test(s), "Enter your Scouting America member ID (numbers only)."),
    password,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "The two passwords don't match.", path: ["confirm"] });

export async function register(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse({
    name: str(fd, "name"),
    email: str(fd, "email"),
    phone: str(fd, "phone"),
    memberId: str(fd, "memberId"),
    password: str(fd, "password"),
    confirm: str(fd, "confirm"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { name, phone, memberId } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { name, phone: phone ?? "", member_id: memberId },
      emailRedirectTo: `${env.siteUrl}/pending`,
    },
  });
  if (error) {
    if (/already/i.test(error.message)) return { error: "That email already has an account. Try signing in." };
    if (/password/i.test(error.message)) return { error: "Please choose a stronger password." };
    return { error: "We couldn't create your account. Please try again." };
  }
  // With email confirmation on, Supabase returns a user with no identities for an existing email.
  if (data.user && data.user.identities?.length === 0)
    return { error: "That email already has an account. Try signing in." };
  if (data.session) redirect("/leader");
  return { ok: true, message: parsed.data.email };
}

export async function forgotPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = email.safeParse(str(fd, "email"));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${env.siteUrl}/reset` });
  // Same answer either way, so nobody can test which emails have accounts.
  return { ok: true, message: parsed.data };
}

export async function setNewPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = z
    .object({ password, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { message: "The two passwords don't match." })
    .safeParse({ password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { error: "Your reset link has expired. Ask for a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (/different|same/i.test(error.message)) return { error: "Choose a password you haven't used here before." };
    if (/reauth/i.test(error.message)) return { error: "For safety, use a fresh reset link: ask for a new one on the Forgot password page." };
    return { error: "We couldn't save that password. Please try again." };
  }
  const resetEmail = claims.claims.email;
  if (typeof resetEmail === "string") await loginSucceeded(resetEmail);
  redirect("/leader");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
