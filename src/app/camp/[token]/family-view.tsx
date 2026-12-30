"use client";

import { useState } from "react";
import { Check, Circle, ExternalLink, Info, Star } from "lucide-react";
import { TopBar, UnitFooter, Card, btn } from "@/components/ui";
import { BadgePicker } from "@/components/badge-picker";
import { dateRange, shortDate } from "@/lib/format";
import { pickProgress } from "@/lib/camp";
import { familyPick, familyUnpick } from "./actions";
import type { FamilyCamp } from "./types";

export function FamilyView({ token, initial }: { token: string; initial: FamilyCamp }) {
  const [camp, setCamp] = useState(initial);
  const p = pickProgress(camp, camp.picks);
  const hasSchedule = camp.periods.length > 0 && camp.offerings.length > 0;
  const readOnly = camp.state !== "open";
  const anyPrereq = camp.badges.some((b) => b.prereq);

  const apply = async (res: Awaited<ReturnType<typeof familyPick>>) => {
    if (!res.ok) return res.error;
    setCamp(res.camp);
    return null;
  };

  return (
    <>
      <TopBar subtitle="Summer camp" />
      <main className="anim-fade-up mx-auto flex max-w-[620px] flex-col gap-4 px-4 pb-10 pt-5">
        <div>
          <p className="m-0 text-[15px] font-semibold text-sa-gray">{camp.title} · {dateRange(camp.starts_on, camp.ends_on)}</p>
          <h1 className="m-0 mt-1 text-[28px] font-extrabold leading-tight tracking-tight">{camp.scout}&apos;s merit badges</h1>
        </div>

        <Card className="flex flex-col gap-2 p-4">
          <Row on={camp.deposit_paid} label="Deposit paid" />
          <Row on={camp.paid_in_full} label="Paid in full" />
          {camp.portal_url ? (
            <a href={camp.portal_url} target="_blank" rel="noopener noreferrer" className={btn.secondary + " mt-1"}>
              <ExternalLink size={18} aria-hidden /> Open your council Parent Portal
            </a>
          ) : null}
        </Card>

        {camp.state === "ended" ? (
          <Note>This camp is over, so badge picks are closed.</Note>
        ) : camp.state === "not_yet" ? (
          <Note>Badge picks open on {shortDate(camp.opens_on!)}. Come back to this page then.</Note>
        ) : camp.state === "closed" ? (
          <Note>Badge picks closed on {shortDate(camp.picks_due!)}. If a class was full, you can still pick another one for that time. Message a leader for anything else.</Note>
        ) : (
          <Note>
            Pick one badge for each class period.{camp.picks_due ? ` Please pick by ${shortDate(camp.picks_due)}.` : ""}{" "}
            {camp.paid_in_full ? "Leaders will register them on the council site and show the results here." : "Leaders will register these once you've paid in full."}
          </Note>
        )}

        {hasSchedule ? (
          <>
            {p.picked || p.waitingOnFamily ? (
              <div className="flex flex-wrap gap-2 text-[14px] font-semibold">
                {p.gotIn ? <Chip tone="ok">{p.gotIn} got in</Chip> : null}
                {p.waitlist ? <Chip tone="pending">{p.waitlist} on a waitlist</Chip> : null}
                {p.toRegister ? <Chip tone="plain">{p.toRegister} waiting to be registered</Chip> : null}
                {p.waitingOnFamily ? <Chip tone="full">{p.waitingOnFamily} full · pick another</Chip> : null}
              </div>
            ) : null}
            <BadgePicker
              schedule={camp}
              picks={camp.picks}
              readOnly={readOnly}
              redoOnly={camp.state === "closed"}
              onPick={async (id) => apply(await familyPick(token, id))}
              onUnpick={async (id) => apply(await familyUnpick(token, id))}
            />
            {anyPrereq ? (
              <p className="m-0 flex items-start gap-2 text-[14px] leading-snug text-sa-gray">
                <Star size={16} className="mt-0.5 shrink-0" aria-hidden />
                ★ means the badge has prerequisites: work your scout must finish before camp. Check the camp&apos;s leader guide.
              </p>
            ) : null}
          </>
        ) : (
          <Note>The leaders haven&apos;t loaded this year&apos;s class schedule yet. Check back soon.</Note>
        )}
        <UnitFooter />
      </main>
    </>
  );
}

function Row({ on, label }: { on: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2.5 text-[17px]">
      {on ? <Check size={22} className="text-ok" strokeWidth={2.6} aria-hidden /> : <Circle size={20} className="text-sa-gray" aria-hidden />}
      <span className={on ? "font-semibold" : "text-sa-gray"}>{label}{on ? "" : " (not yet)"}</span>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="m-0 flex items-start gap-2 rounded-2xl bg-sa-blue/10 px-4 py-3 text-[16px] leading-snug">
      <Info size={20} className="mt-0.5 shrink-0 text-sa-blue" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

const CHIP = {
  ok: "border-ok-border bg-ok-bg text-ok",
  pending: "border-pending-border bg-pending-bg text-pending",
  full: "border-full-border bg-full-bg text-full",
  plain: "border-line bg-surface text-sa-gray",
};

export function Chip({ tone, children }: { tone: keyof typeof CHIP; children: React.ReactNode }) {
  return <span className={`rounded-full border px-2.5 py-1 ${CHIP[tone]}`}>{children}</span>;
}
