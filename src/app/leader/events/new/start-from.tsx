"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, CopyPlus, Search } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { btn, field } from "@/components/ui";
import { compactRange } from "@/lib/format";

export type PastTrip = { id: string; title: string; starts_on: string; ends_on: string; status: string };

/** Lets a leader start a new trip from any earlier one: upcoming, past or cancelled. */
export function StartFrom({ trips, copied }: { trips: PastTrip[]; copied: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const close = useCallback(() => setOpen(false), []);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? trips.filter((t) => t.title.toLowerCase().includes(q)) : trips;
  }, [query, trips]);
  if (trips.length === 0) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn.secondary + " w-full gap-2"}>
        <CopyPlus size={20} aria-hidden /> {copied ? "Copy a different trip" : "Start from an earlier trip"}
      </button>
      <Sheet open={open} onClose={close} title="Start from an earlier trip">
        <p className="m-0 text-[15px] text-sa-gray">Copies the details. You pick the new dates; sign-ups aren&apos;t copied.</p>
        {trips.length > 6 ? (
          <label className="relative block">
            <span className="sr-only">Search trips</span>
            <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sa-gray" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search trips" className={field + " pl-11"} />
          </label>
        ) : null}
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          {shown.length === 0 ? <p className="m-0 p-4 text-center text-sa-gray">No trips match.</p> : null}
          {shown.map((t) => (
            <Link
              key={t.id}
              href={`/leader/events/new?from=${t.id}`}
              replace
              onClick={close}
              className="flex min-h-[60px] items-center gap-3 border-b border-sa-blue/10 px-4 py-2.5 last:border-b-0"
            >
              <span className="flex flex-1 flex-col">
                <span className="text-[17px] font-semibold">{t.title}</span>
                <span className="text-[14px] text-sa-gray">
                  {compactRange(t.starts_on, t.ends_on)}
                  {t.status === "cancelled" ? " · Cancelled" : t.status === "draft" ? " · Draft" : ""}
                </span>
              </span>
              <ChevronRight size={20} className="text-sa-pale" aria-hidden />
            </Link>
          ))}
        </div>
      </Sheet>
    </>
  );
}
