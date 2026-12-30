import { createPublicClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { buildIcs, icsResponse } from "@/lib/ics";
import type { OpenEvent, PublicEvent } from "../types";

export async function GET(_req: Request, ctx: RouteContext<"/trip/[code]/calendar.ics">) {
  const { code } = await ctx.params;
  if (!/^[A-Za-z0-9]{4,40}$/.test(code)) return new Response("Not found", { status: 404 });
  const { data } = await createPublicClient().rpc("public_event", { p_code: code });
  const found = data as PublicEvent | null;
  if (!found || found.state === "ended" || found.state === "cancelled") return new Response("Not found", { status: 404 });
  const e = found as OpenEvent;
  const body = buildIcs(`${e.troop_name} – ${e.title}`, [
    {
      uid: code,
      title: `${e.troop_name}: ${e.title}`,
      startsOn: e.starts_on,
      endsOn: e.ends_on,
      startsAt: e.starts_at,
      endsAt: e.ends_at,
      location: e.location,
      description: e.meet_details,
      url: `${env.siteUrl}/trip/${code}`,
    },
  ]);
  return icsResponse(body, "troop61-trip.ics");
}
