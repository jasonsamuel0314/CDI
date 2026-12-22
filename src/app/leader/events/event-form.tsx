"use client";

import { useActionState, useState } from "react";
import { saveEvent } from "@/app/leader/actions";
import { SubmitButton } from "@/components/form";
import { Card, ErrorNote, field, labelCls } from "@/components/ui";
import { EVENT_TYPES, tripParts } from "@/lib/format";
import type { EventRow } from "@/lib/trips";

type Leader = { id: string; name: string };

export function EventForm({ event, leaders, meId }: { event?: EventRow; leaders: Leader[]; meId: string }) {
  const [state, action] = useActionState(saveEvent, {});
  const [free, setFree] = useState(event ? event.cost_cents === 0 : false);
  const [start, setStart] = useState(event?.starts_on ?? "");
  const [end, setEnd] = useState(event?.ends_on ?? "");
  const parts = start ? tripParts(start, end && end >= start ? end : start) : [];
  const area = field.replace("h-[52px]", "min-h-[104px] py-3");

  return (
    <form action={action} className="flex flex-col gap-4">
      {event?.id ? <input type="hidden" name="id" value={event.id} /> : null}
      <Card className="flex flex-col gap-4 p-4">
        <label className={labelCls}>
          Trip name
          <input name="title" required maxLength={120} defaultValue={event?.title} placeholder="e.g. Winter Klondike Campout" className={field} />
        </label>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 text-[14px] text-sa-gray">Type</legend>
          <div className="flex flex-wrap gap-2">
            {EVENT_TYPES.map((t) => (
              <label key={t.id} className="cursor-pointer">
                <input type="radio" name="event_type" value={t.id} defaultChecked={(event?.event_type ?? "campout") === t.id} className="peer sr-only" />
                <span className="inline-flex h-11 items-center rounded-full border border-line bg-surface px-4 text-[16px] font-semibold text-sa-gray transition peer-checked:border-sa-blue peer-checked:bg-sa-blue peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-sa-blue">
                  {t.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Starts
            <input name="starts_on" type="date" required value={start} onChange={(e) => { setStart(e.target.value); if (!end || end < e.target.value) setEnd(e.target.value); }} className={field} />
          </label>
          <label className={labelCls}>
            Ends
            <input name="ends_on" type="date" required min={start} value={end} onChange={(e) => setEnd(e.target.value)} className={field} />
          </label>
        </div>
        {parts.length > 1 ? (
          <p className="m-0 text-[14px] text-sa-gray">Adults will sign up for: {parts.join(" · ")}</p>
        ) : null}
        <label className={labelCls}>
          Where
          <input name="location" maxLength={200} defaultValue={event?.location ?? ""} placeholder="Campground or park, town" className={field} />
        </label>
        <label className={labelCls}>
          Meeting time and place
          <input name="meet_details" maxLength={500} defaultValue={event?.meet_details ?? ""} placeholder="Fri 5:30 PM at the church lot" className={field} />
        </label>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <label className="flex min-h-12 items-center justify-between gap-3 text-[17px] font-semibold">
          Free event
          <input type="checkbox" name="free" checked={free} onChange={(e) => setFree(e.target.checked)} className="h-7 w-12 cursor-pointer appearance-none rounded-full bg-line transition before:block before:h-6 before:w-6 before:translate-x-0.5 before:translate-y-0.5 before:rounded-full before:bg-surface before:shadow before:transition checked:bg-ok checked:before:translate-x-[22px]" />
        </label>
        {!free ? (
          <label className={labelCls}>
            Cost per scout
            <span className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[17px] text-sa-gray">$</span>
              <input name="cost" inputMode="decimal" required defaultValue={event && event.cost_cents ? String(event.cost_cents / 100) : ""} placeholder="45" className={field + " pl-8"} />
            </span>
          </label>
        ) : <input type="hidden" name="cost" value="" />}
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Sign up by (optional)
            <input name="signup_deadline" type="date" max={end || undefined} defaultValue={event?.signup_deadline ?? ""} className={field} />
          </label>
          <label className={labelCls}>
            Spots (optional)
            <input name="max_scouts" inputMode="numeric" defaultValue={event?.max_scouts ?? ""} placeholder="No limit" className={field} />
          </label>
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <label className={labelCls}>
          What to bring (one item per line)
          <textarea name="what_to_bring" maxLength={2000} defaultValue={event?.what_to_bring ?? ""} placeholder={"Sleeping bag (rated 20°F)\nWarm layers\nClass A uniform"} className={area} />
        </label>
        <label className={labelCls}>
          Details for parents (optional)
          <textarea name="description" maxLength={2000} defaultValue={event?.description ?? ""} className={area} />
        </label>
        <label className={labelCls}>
          Leader in charge
          <select name="leader_in_charge" defaultValue={event?.leader_in_charge ?? meId} className={field}>
            <option value="">Not set</option>
            {leaders.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        </label>
        <label className="flex min-h-12 items-center gap-3 text-[16px]">
          <input type="checkbox" name="draft" defaultChecked={event?.status === "draft"} className="h-6 w-6 accent-sa-blue" />
          <span>
            <strong>Save as draft</strong>
            <span className="block text-[14px] text-sa-gray">The link won&apos;t work until you publish it.</span>
          </span>
        </label>
      </Card>

      <ErrorNote>{state.error}</ErrorNote>
      <SubmitButton pendingText="Saving…">{event?.id ? "Save changes" : "Create event"}</SubmitButton>
    </form>
  );
}
