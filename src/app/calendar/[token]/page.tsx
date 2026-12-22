import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Apple, CalendarRange, Mail } from "lucide-react";
import { createPublicClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { Card, TopBar, UnitFooter, btn } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";

export const metadata: Metadata = { title: "Troop calendar" };

export default async function CalendarPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9]{16,64}$/.test(token)) notFound();
  const { data } = await createPublicClient().rpc("public_calendar", { p_token: token });
  if (!data) notFound();

  const https = `${env.siteUrl}/calendar/${token}/feed.ics`;
  const webcal = https.replace(/^https?:/, "webcal:");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const outlook = `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=${encodeURIComponent("Troop 61 events")}`;

  return (
    <>
      <TopBar subtitle="Stony Point, NY" />
      <main className="anim-fade-up mx-auto flex max-w-[560px] flex-col gap-4 px-5 pb-10 pt-6">
        <div>
          <h1 className="m-0 text-[28px] font-extrabold tracking-tight">All troop events in your calendar</h1>
          <p className="mt-1 text-[16px] leading-relaxed text-sa-gray">
            Add once and every troop trip shows up on your phone, including date changes and cancellations. It only
            holds trip names, dates and places.
          </p>
        </div>
        <Card className="flex flex-col gap-3 p-5">
          <a href={webcal} className={btn.primary}>
            <Apple size={20} aria-hidden /> iPhone, iPad or Mac
          </a>
          <a href={google} target="_blank" rel="noopener noreferrer" className={btn.secondary}>
            <CalendarRange size={20} aria-hidden /> Google Calendar (Android)
          </a>
          <a href={outlook} target="_blank" rel="noopener noreferrer" className={btn.secondary}>
            <Mail size={20} aria-hidden /> Outlook
          </a>
        </Card>
        <Card className="flex flex-col gap-2 p-5">
          <div className="text-[16px] font-bold text-sa-blue">Another calendar app?</div>
          <p className="m-0 text-[15px] text-sa-gray">Look for &ldquo;Subscribe&rdquo; or &ldquo;Add from URL&rdquo; and paste this link:</p>
          <code className="break-all rounded-xl bg-[#EEF3FA] px-3 py-2 text-[14px]">{https}</code>
          <CopyButton value={https} />
        </Card>
        <p className="m-0 text-[15px] text-sa-gray">
          Google Calendar on Android: add it on a computer at calendar.google.com first; it then appears on your phone.
        </p>
        <UnitFooter />
      </main>
    </>
  );
}
