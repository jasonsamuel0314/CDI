"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/** Bottom sheet with a dimmed backdrop. Closes on backdrop tap or Escape. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  // Render at the end of <body>: an animated (transformed) page wrapper would otherwise become the
  // containing block for this fixed sheet and pull it up the screen.
  return createPortal(
    <>
      <div aria-hidden onClick={onClose} className="anim-fade-in fixed inset-0 z-40 bg-[rgba(10,26,51,.32)] backdrop-blur-[6px]" />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="glass-strong anim-sheet-up fixed inset-x-0 bottom-0 z-50 rounded-t-[28px] border-x-0 border-b-0 shadow-[0_-12px_40px_rgba(0,30,70,.18)] outline-none"
      >
        <div className="mx-auto flex max-h-[88dvh] max-w-[560px] flex-col gap-3.5 overflow-y-auto [&>*]:shrink-0 px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2.5">
          <div aria-hidden className="h-[5px] w-10 self-center rounded bg-line" />
          <div className="flex items-start gap-3">
            <h2 className="m-0 flex-1 text-[22px] font-extrabold leading-tight">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 flex h-11 w-11 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue">
              <X size={22} aria-hidden />
            </button>
          </div>
          {children}
        </div>
      </div>
    </>,
    document.body,
  );
}

export function MethodPicker({ value, onChange }: { value: string | null; onChange: (m: "venmo" | "zelle" | "cash" | "check") => void }) {
  const methods = [
    { id: "venmo", label: "Venmo" },
    { id: "zelle", label: "Zelle" },
    { id: "cash", label: "Cash" },
    { id: "check", label: "Check" },
  ] as const;
  return (
    <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-2">
      {methods.map((m) => (
        <button
          key={m.id}
          type="button"
          role="radio"
          aria-checked={value === m.id}
          onClick={() => onChange(m.id)}
          className={`h-[54px] rounded-2xl border-2 text-[17px] font-semibold transition ${value === m.id ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface"}`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
