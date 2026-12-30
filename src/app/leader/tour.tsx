"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export const TOUR_KEY = "t61.tourDone";
export const TOUR_DONE_EVENT = "t61:tour-done";

const STEPS: { target?: string; title: string; body: string }[] = [
  { title: "Welcome to Troop 61 leaders!", body: "Here's a quick tour of the leader pages: 6 short tips. You can skip it and see it again from Help." },
  { target: "home", title: "Home", body: "Every leader tool starts here: Trips, Troop fees, Conferences & boards, and Admin for admins." },
  { target: "events", title: "Events", body: "All your trips. Tap New event to plan one, then copy the parent link into Scoutbook. Families sign up from that link." },
  { target: "payments", title: "Payments", body: "When a parent says they paid, it shows up here. Check Venmo or Zelle, then tap Confirm." },
  { target: "roster", title: "Roster", body: "Your scouts and leaders. Import the Scoutbook export here to keep names up to date." },
  { target: "settings", title: "Settings", body: "Venmo and Zelle details for parents, the family calendar link, and your account." },
  { target: "help", title: "Help", body: "Stuck? Tap here any time for step-by-step answers." },
];

type Box = { top: number; left: number; width: number; height: number };

/** A short guided tour, shown the first time a leader opens the site on this device. */
export function Tour() {
  const [step, setStep] = useState<number | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let seen = true;
    try {
      seen = localStorage.getItem(TOUR_KEY) === "1";
    } catch {}
    if (seen) return;
    // Wait a moment so the page has settled before pointing at things.
    const t = window.setTimeout(() => setStep(0), 400);
    return () => window.clearTimeout(t);
  }, []);

  const current = step === null ? null : STEPS[step];

  useLayoutEffect(() => {
    if (!current) return;
    const measure = () => {
      const el = current.target ? document.querySelector<HTMLElement>(`[data-tour="${current.target}"]`) : null;
      const r = el?.getBoundingClientRect();
      setBox(r && r.width > 0 ? { top: r.top, left: r.left, width: r.width, height: r.height } : null);
    };
    measure();
    card.current?.focus();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [current]);

  const finish = useCallback(() => {
    try {
      localStorage.setItem(TOUR_KEY, "1");
    } catch {}
    setStep(null);
    window.dispatchEvent(new Event(TOUR_DONE_EVENT));
  }, []);

  useEffect(() => {
    if (step === null) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [step, finish]);

  if (step === null || !current) return null;
  const last = step === STEPS.length - 1;
  const pad = 6;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const below = box ? box.top + box.height / 2 < vh / 2 : false;
  const cardPos: React.CSSProperties = !box
    ? { top: "50%", transform: "translateY(-50%)" }
    : below
      ? { top: box.top + box.height + pad + 14 }
      : { bottom: vh - box.top + pad + 14 };

  return (
    <div className="no-print fixed inset-0 z-[60]">
      {box ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-[22px]"
          style={{
            outline: "3px solid #CE1126",
            outlineOffset: 0,
            top: box.top - pad,
            left: box.left - pad,
            width: box.width + pad * 2,
            height: box.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(10,26,51,.55)",
          }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-[rgba(10,26,51,.55)]" />
      )}
      <div
        ref={card}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        className="glass-strong anim-fade-in fixed inset-x-4 mx-auto flex max-w-[420px] flex-col gap-3 rounded-[24px] p-5 shadow-[0_14px_40px_rgba(0,20,50,.35)] outline-none"
        style={cardPos}
      >
        <div className="text-[13px] font-semibold text-sa-gray">
          Tip {step + 1} of {STEPS.length}
        </div>
        <h2 id="tour-title" className="m-0 text-[21px] font-extrabold leading-tight">{current.title}</h2>
        <p className="m-0 text-[16px] leading-snug">{current.body}</p>
        <div className="mt-1 flex items-center gap-2">
          <button type="button" onClick={finish} className="min-h-11 px-2 text-[16px] font-semibold text-sa-gray">
            {last ? "" : "Skip tour"}
          </button>
          <span className="flex-1" />
          {step > 0 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="h-11 rounded-full px-4 text-[16px] font-semibold text-sa-blue">
              Back
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => (last ? finish() : setStep(step + 1))}
            className="h-11 rounded-full bg-sa-blue px-5 text-[16px] font-bold text-white"
          >
            {last ? "Got it" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Help page button: shows the tour again on the Events page. */
export function ReplayTourButton({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        try {
          localStorage.removeItem(TOUR_KEY);
        } catch {}
        router.push("/leader");
      }}
    >
      Show the leader tour again
    </button>
  );
}
