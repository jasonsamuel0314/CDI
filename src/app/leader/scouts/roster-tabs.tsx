"use client";

import { useState, type ReactNode } from "react";

type Tab = "scouts" | "leaders";

export function RosterTabs({ initial, counts, scouts, leaders }: { initial: Tab; counts: Record<Tab, number>; scouts: ReactNode; leaders: ReactNode }) {
  const [tab, setTab] = useState<Tab>(initial);
  const choose = (t: Tab) => {
    setTab(t);
    window.history.replaceState(null, "", t === "leaders" ? "?tab=leaders" : window.location.pathname);
  };
  return (
    <>
      <div role="tablist" aria-label="Roster" className="grid grid-cols-2 gap-1 rounded-[16px] bg-sa-blue/10 p-1">
        {(["scouts", "leaders"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => choose(t)}
            className={`flex h-11 items-center justify-center gap-2 rounded-[12px] text-[16px] font-semibold transition ${tab === t ? "bg-surface text-sa-blue shadow-sm" : "text-sa-gray"}`}
          >
            {t === "scouts" ? "Scouts" : "Leaders"}
            <span className={`rounded-full px-2 text-[13px] tabular-nums ${tab === t ? "bg-sa-blue/10" : "bg-surface/60"}`}>{counts[t]}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" className="flex flex-col gap-4">{tab === "scouts" ? scouts : leaders}</div>
    </>
  );
}
