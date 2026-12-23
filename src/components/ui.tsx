import Link from "next/link";
import { Check, Hourglass, Circle, AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { HomeEmblem } from "./emblem";
import { ThemeToggle } from "./theme-toggle";

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 h-14 px-5 rounded-2xl bg-sa-blue text-white text-[18px] font-bold shadow-[0_8px_24px_rgba(0,63,135,.25)] active:scale-[.98] transition disabled:bg-muted disabled:text-sa-gray disabled:shadow-none",
  cta: "inline-flex items-center justify-center gap-2 h-14 px-5 rounded-2xl bg-sa-red text-white text-[19px] font-bold shadow-[0_8px_24px_rgba(206,17,38,.28)] active:scale-[.98] transition disabled:bg-muted disabled:text-sa-gray disabled:shadow-none",
  ok: "inline-flex items-center justify-center gap-2 h-12 px-4 rounded-xl bg-ok text-white font-bold active:scale-[.98] transition",
  secondary:
    "inline-flex items-center justify-center gap-2 min-h-12 px-4 rounded-2xl border border-line bg-surface text-sa-blue font-semibold active:scale-[.98] transition",
  quiet: "inline-flex items-center justify-center min-h-11 px-3 text-sa-blue font-semibold underline-offset-4 hover:underline",
  danger: "inline-flex items-center justify-center gap-2 h-14 px-5 rounded-2xl bg-sa-red text-white text-[18px] font-bold disabled:bg-muted disabled:text-sa-gray",
};

export const field =
  "h-[52px] w-full rounded-[14px] border border-line bg-surface px-3.5 text-[17px] text-ink placeholder:text-sa-gray";
export const labelCls = "flex flex-col gap-1 text-[14px] text-sa-gray";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`glass shadow-float rounded-[20px] ${className}`}>{children}</div>;
}

export function SolidCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[18px] bg-surface shadow-[0_6px_20px_rgba(0,63,135,.08)] ${className}`}>{children}</div>;
}

export type PayState = "unpaid" | "reported" | "confirmed" | "not_received" | "free";

export function PayBadge({ state, method }: { state: PayState; method?: string | null }) {
  const m = method ? ` · ${method}` : "";
  if (state === "confirmed")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-ok-border bg-ok-bg px-2.5 py-1 text-[14px] font-semibold text-ok">
        <Check size={15} strokeWidth={2.6} aria-hidden /> Paid{m}
      </span>
    );
  if (state === "reported")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-pending-border bg-pending-bg px-2.5 py-1 text-[14px] font-semibold text-pending">
        <Hourglass size={15} strokeWidth={2.2} aria-hidden /> Reported{m}
      </span>
    );
  if (state === "not_received")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-sa-red/30 bg-surface px-2.5 py-1 text-[14px] font-semibold text-sa-red">
        <AlertTriangle size={15} strokeWidth={2.2} aria-hidden /> Not received
      </span>
    );
  if (state === "free")
    return <span className="inline-flex items-center rounded-full bg-ok-bg px-2.5 py-1 text-[14px] font-semibold text-ok">Free</span>;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[14px] font-semibold text-sa-gray">
      <Circle size={14} strokeWidth={2.2} aria-hidden /> Unpaid
    </span>
  );
}

export function TopBar({ subtitle, right, back }: { subtitle: string; right?: ReactNode; back?: string }) {
  return (
    <header className="glass no-print sticky top-0 z-30 border-x-0 border-t-0 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-[68px] max-w-[720px] items-center gap-3 px-4">
        {back ? (
          <Link
            href={back}
            aria-label="Back"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>
        ) : null}
        <HomeEmblem size={40} />
        <div className="flex flex-col leading-tight">
          <span className="text-[17px] font-extrabold text-sa-blue">Troop 61</span>
          <span className="text-[13px] text-sa-gray">{subtitle}</span>
        </div>
        <span className="flex-1" />
        <ThemeToggle />
        {right}
      </div>
    </header>
  );
}

export function UnitFooter() {
  return (
    <p className="no-print mt-4 px-1 text-[14px] leading-snug text-sa-gray">
      Troop 61, Stony Point, NY — a unit of Scouting America. This site is run by Troop 61 volunteers.
    </p>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <h1 className="m-0 text-[28px] font-extrabold leading-tight tracking-tight">{children}</h1>
      {sub ? <p className="mt-1 text-[16px] text-sa-gray">{sub}</p> : null}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl border border-sa-red/30 bg-surface px-3 py-2 text-[15px] font-semibold text-sa-red">
      {children}
    </p>
  );
}
