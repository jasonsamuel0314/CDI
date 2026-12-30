"use client";

import { startTransition, useActionState } from "react";
import { Card, ErrorNote, btn, field, labelCls } from "@/components/ui";
import { saveSeason } from "./actions";

type Initial = { id?: string; name: string; amount_cents?: number; starts_on: string; ends_on: string; due_on: string };

export function SeasonForm({ initial }: { initial: Initial }) {
  const [state, action, pending] = useActionState(saveSeason, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="flex flex-col gap-4"
    >
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      <Card className="flex flex-col gap-4 p-4">
        <label className={labelCls}>
          Name
          <input name="name" required maxLength={80} defaultValue={initial.name} className={field} />
        </label>
        <label className={labelCls}>
          Fee per scout
          <input name="amount" required inputMode="decimal" defaultValue={initial.amount_cents ? String(initial.amount_cents / 100) : ""} placeholder="e.g. 50" className={field} />
        </label>
        <label className={labelCls}>
          Due by
          <input name="due_on" type="date" required defaultValue={initial.due_on} className={field} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Season starts
            <input name="starts_on" type="date" required defaultValue={initial.starts_on} className={field} />
          </label>
          <label className={labelCls}>
            Season ends
            <input name="ends_on" type="date" required defaultValue={initial.ends_on} className={field} />
          </label>
        </div>
        <p className="m-0 text-[14px] text-sa-gray">Every scout on the roster owes the fee, including scouts who join during the season. You can waive it or change the amount for one scout later.</p>
      </Card>
      <ErrorNote>{state.error}</ErrorNote>
      <button type="submit" disabled={pending} aria-busy={pending} className={btn.primary}>
        {pending ? "Saving…" : initial.id ? "Save changes" : "Start collecting"}
      </button>
    </form>
  );
}
