import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { env } from "./env";

/** The admin area asks for the password again and unlocks for 15 minutes. */
const COOKIE = "t61_admin";
export const UNLOCK_MINUTES = 15;

function sign(userId: string, exp: number): string {
  const secret = env.supabaseServiceKey || "dev-only-secret";
  return createHmac("sha256", secret).update(`${userId}.${exp}`).digest("base64url");
}

export async function isUnlocked(userId: string): Promise<boolean> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
  const [expText, mac] = value.split(".");
  const exp = Number(expText);
  if (!exp || exp < Date.now() || !mac) return false;
  const want = Buffer.from(sign(userId, exp));
  const got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got);
}

export async function unlock(userId: string): Promise<void> {
  const exp = Date.now() + UNLOCK_MINUTES * 60_000;
  (await cookies()).set(COOKIE, `${exp}.${sign(userId, exp)}`, {
    httpOnly: true,
    secure: env.siteUrl.startsWith("https"),
    sameSite: "strict",
    path: "/",
    maxAge: UNLOCK_MINUTES * 60,
  });
}

export async function lock(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
