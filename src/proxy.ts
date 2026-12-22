import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Only pages that involve leader sign-in. Public event links (/e/...) skip it.
  matcher: ["/leader/:path*", "/admin/:path*", "/login", "/register", "/pending", "/reset"],
};
