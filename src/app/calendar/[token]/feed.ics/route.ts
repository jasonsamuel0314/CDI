import { createPublicClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { buildIcs, icsResponse } from "@/lib/ics";

type Feed = {
  troop_name: string;
  events: {
    id: string; code: string; title: string; location: string | null; meet_details: string | null;
    starts_on: string; ends_on: string; starts_at?: string | null; ends_at?: string | null; cancelled: boolean; ended: boolean;
  }[];
};

export async function GET(_req: Request, ctx: RouteContext<"/calendar/[token]/feed.ics">) {
  const { token } = await ctx.params;
  if (!/^[A-Za-z0-9]{16,64}$/.test(token)) return new Response("Not found", { status: 404 });
  const { data } = await createPublicClient().rpc("public_calendar", { p_token: token });
  const feed = data as Feed | null;
  if (!feed) return new Response("Not found", { status: 404 });
  const body = buildIcs(`${feed.troop_name} events`, feed.events.map((e) => ({
    uid: e.id,
    title: `${feed.troop_name}: ${e.title}`,
    startsOn: e.starts_on,
    endsOn: e.ends_on,
    startsAt: e.starts_at,
    endsAt: e.ends_at,
    location: e.location,
    description: e.meet_details,
    url: e.ended || e.cancelled ? null : `${env.siteUrl}/trip/${e.code}`,
    cancelled: e.cancelled,
  })));
  return icsResponse(body, "troop61-events.ics");
}
