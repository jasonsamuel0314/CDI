"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { reviewPayment } from "@/app/leader/actions";
import { reviewFee } from "@/app/leader/fees/actions";
import { ErrorNote, btn } from "@/components/ui";

/** Confirm buttons for a trip payment (paymentId) or a troop fee (fee). */
export function ReviewButtons({ paymentId, fee, method }: { paymentId?: string; fee?: { seasonId: string; scoutId: string }; method: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const go = (v: "confirmed" | "not_received") =>
    start(async () => {
      setError("");
      const res = fee ? await reviewFee(fee, v) : await reviewPayment(paymentId ?? "", v);
      if (!res.ok) setError(res.error);
    });
  return (
    <>
      <div className="grid grid-cols-[3fr_2fr] gap-2">
        <button type="button" disabled={pending} onClick={() => go("confirmed")} className={btn.ok}>
          <Check size={20} strokeWidth={3} aria-hidden /> Confirm
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => window.confirm(`Mark as not received? Only do this after checking the ${method} account.`) && go("not_received")}
          className={btn.secondary + " whitespace-nowrap px-2 text-[15px]"}
        >
          Not received
        </button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}
