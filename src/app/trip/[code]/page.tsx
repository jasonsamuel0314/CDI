import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Tent, Ban } from "lucide-react";
import { createPublicClient } from "@/lib/supabase/server";
import { TopBar, UnitFooter, Card } from "@/components/ui";
import { EventView } from "./event-view";
import type { OpenEvent, PublicEvent, PublicScout } from "./types";

export const metadata: Metadata = { title: "Event", robots: { index: false, follow: false } };

export default async function PublicEventPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{4,40}$/.test(code)) notFound();
  const supabase = createPublicClient();
  const { data } = await supabase.rpc("public_event", { p_code: code });
  const event = data as PublicEvent | null;
  if (!event) notFound();

  if (event.state === "ended" || event.state === "cancelled") {
    const cancelled = event.state === "cancelled";
    return (
      <>
        <TopBar subtitle="Stony Point, NY" />
        <main className="anim-fade-up mx-auto flex max-w-[520px] flex-col items-center gap-4 px-6 pb-10 pt-16 text-center">
          <span className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-surface text-sa-blue shadow-[0_12px_32px_rgba(0,63,135,.15)]">
            {cancelled ? <Ban size={42} strokeWidth={1.8} aria-hidden /> : <Tent size={44} strokeWidth={1.8} aria-hidden />}
          </span>
          <h1 className="m-0 text-[30px] font-extrabold tracking-tight">
            {cancelled ? "This event was cancelled" : "This event has ended"}
          </h1>
          <p className="m-0 text-[17px] leading-relaxed text-sa-gray">
            {cancelled
              ? "Sign-ups and payments for this event are closed."
              : "Sign-ups and payment reporting for this trip are closed. Thanks to everyone who came out!"}
          </p>
          <Card className="w-full p-5 text-left">
            <div className="text-[16px] font-bold text-sa-blue">Still owe for this trip, or have a question?</div>
            <div className="mt-1 text-[16px] leading-relaxed">
              Message the troop leaders through Scoutbook, and they&apos;ll sort it out with you.
            </div>
          </Card>
          <p className="m-0 text-[15px] text-sa-gray">Look for the next event link in your Scoutbook messages.</p>
          <UnitFooter />
        </main>
      </>
    );
  }

  const [{ data: scouts }, { data: calToken }] = await Promise.all([
    supabase.rpc("public_scouts", { p_code: code }),
    supabase.rpc("public_calendar_token", { p_code: code }),
  ]);
  return (
    <EventView
      code={code}
      event={event as OpenEvent}
      scouts={(scouts as PublicScout[] | null) ?? []}
      calendarHref={calToken ? `/calendar/${calToken}` : null}
    />
  );
}
