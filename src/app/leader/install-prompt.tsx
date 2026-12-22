"use client";

import { useEffect, useState } from "react";
import { Share, SquarePlus, X } from "lucide-react";
import { Emblem } from "@/components/emblem";
import { TOUR_DONE_EVENT, TOUR_KEY } from "./tour";

const DISMISS_KEY = "t61.installDismissed";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Suggests adding the site to the home screen, so it opens like an app. Hidden once added or dismissed. */
export function InstallPrompt() {
  const [mode, setMode] = useState<"android" | "ios" | null>(null);
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || read(DISMISS_KEY) === "1") return;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    let installEvent: InstallEvent | null = null;
    // Wait until the first-time tour is out of the way.
    const show = () => {
      if (read(TOUR_KEY) !== "1") return;
      if (installEvent) setMode("android");
      else if (ios) setMode("ios");
    };
    const onPrompt = (e: Event) => {
      e.preventDefault();
      installEvent = e as InstallEvent;
      setDeferred(installEvent);
      show();
    };
    const onInstalled = () => setMode(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(TOUR_DONE_EVENT, show);
    const t = window.setTimeout(show, 0);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(TOUR_DONE_EVENT, show);
    };
  }, []);

  if (!mode) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setMode(null);
  };

  return (
    <div role="region" aria-label="Add to home screen" className="glass anim-fade-in no-print mb-4 flex items-start gap-3 rounded-[20px] p-4">
      <Emblem size={40} />
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="text-[17px] font-bold leading-tight">Add Troop 61 to your home screen</div>
        {mode === "android" ? (
          <>
            <p className="m-0 text-[15px] text-sa-gray">It opens like an app, with the troop logo.</p>
            <button
              type="button"
              onClick={async () => {
                if (!deferred) return;
                await deferred.prompt();
                await deferred.userChoice;
                // The browser's install offer can only be used once: hide the banner either way.
                setMode(null);
                setDeferred(null);
              }}
              className="mt-1 inline-flex h-11 items-center justify-center gap-2 self-start rounded-full bg-sa-blue px-5 text-[16px] font-bold text-white"
            >
              <SquarePlus size={18} aria-hidden /> Add
            </button>
          </>
        ) : (
          <p className="m-0 text-[15px] text-sa-gray">
            Tap <Share size={16} className="inline align-[-2px] text-sa-blue" aria-label="Share" /> at the bottom of Safari, then
            <strong className="text-ink"> Add to Home Screen</strong>. It opens like an app, with the troop logo.
          </p>
        )}
      </div>
      <button type="button" onClick={dismiss} aria-label="Don't show this again" className="-m-1 flex h-10 w-10 items-center justify-center rounded-full text-sa-gray">
        <X size={20} aria-hidden />
      </button>
    </div>
  );
}
