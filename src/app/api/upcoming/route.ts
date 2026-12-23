import { createPublicClient } from "@/lib/supabase/server";

/**
 * The troop home page (troop61stonypointny.com) lists upcoming trips from here. Only trip
 * names and start dates, which the home page shows to anyone, so any site may read it.
 */
export async function GET() {
  const { data, error } = await createPublicClient().rpc("public_upcoming");
  const trips = error || !Array.isArray(data)
    ? null
    : (data as { title: string; starts_on: string }[]).map((t) => ({ title: t.title, starts_on: t.starts_on }));
  return Response.json(
    { trips: trips ?? [] },
    {
      status: trips ? 200 : 503,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": trips ? "public, max-age=300, s-maxage=300" : "no-store",
      },
    },
  );
}
