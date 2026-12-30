import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/** Pages that involve leader sign-in. Public links (/trip/..., /fee/..., /camp/...) don't need the session refreshed. */
const SESSION_PATHS = /^\/(leader|admin|login|register|pending|reset)(\/|$)/;

/**
 * A fresh nonce per request: only scripts the site itself rendered can run, so injected
 * markup can't run code even if some got through. Next.js adds the nonce to its own scripts.
 */
function contentSecurityPolicy(nonce: string) {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // React sets style attributes (spotlight, progress bars), which need 'unsafe-inline'. Styles can't run code.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/**
 * Old camp links (/c/<token>) forward to /camp/<token> here rather than in next.config.ts:
 * the redirect carries the family's private token, and only here can it be sent with
 * no-store and noindex. A link on the old trips. address goes straight to app.
 */
function oldCampLink(request: NextRequest) {
  const m = /^\/c\/(.*)$/.exec(request.nextUrl.pathname);
  if (!m) return null;
  const host = request.headers.get("host") === "trips.troop61stonypointny.com" ? "https://app.troop61stonypointny.com" : request.nextUrl.origin;
  const response = NextResponse.redirect(`${host}/camp/${m[1]}${request.nextUrl.search}`, 308);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export async function proxy(request: NextRequest) {
  const camp = oldCampLink(request);
  if (camp) return camp;
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);

  const response = SESSION_PATHS.test(request.nextUrl.pathname)
    ? await updateSession(request, headers)
    : NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Every page, but not built files, images or the icons.
  matcher: ["/((?!_next/static|_next/image|brand/|favicon\\.ico|apple-icon\\.png|icon|manifest\\.webmanifest).*)"],
};
