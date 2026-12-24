import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { runBackup } from "@/lib/backup";

/**
 * Runs once a day (see vercel.json). Keeps the free Supabase project awake, archives
 * finished trips, and emails a backup: every Sunday, and on other days when anything changed.
 */
export async function GET(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  const want = `Bearer ${env.cronSecret}`;
  const ok = env.cronSecret && auth.length === want.length && timingSafeEqual(Buffer.from(auth), Buffer.from(want));
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data, error } = await createServiceClient().rpc("daily_maintenance");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(new Date());
  const force = request.nextUrl.searchParams.get("backup") === "1";
  const backup = await runBackup(weekday === "Sun" || force ? "weekly" : "daily");
  return NextResponse.json({ maintenance: data, backup });
}
