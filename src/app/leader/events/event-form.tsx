"use client";

import { startTransition, useActionState, useState } from "react";
import { saveEvent } from "@/app/leader/actions";
import { Card, ErrorNote, btn, field, labelCls } from "@/components/ui";
import { EVENT_TYPES, tripParts } from "@/lib/format";
import { campParts, type CampInfo } from "@/lib/camp";
import type { EventRow } from "@/lib/trips";

type Leader = { id: string; name: string };

export function EventForm({ event, camp, leaders, meId }: { event?: EventRow; camp?: CampInfo | null; leaders: Leader[]; meId: string }) {
  const [state, action, pending] = useActionState(saveEvent, {});
  const [free, setFree] = useState(event ? event.cost_cents === 0 && !event.outside_cents : false);
  const [outside, setOutside] = useState(event?.outside_cents ? String(event.outside_cents / 100) : "");
  const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");
  const [start, setStart] = useState(event?.starts_on ?? "");
  const [end, setEnd] = useState(event?.ends_on ?? "");
  const [type, setType] = useState(event?.event_type ?? "campout");
  const isCamp = type === "camp";
  const parts = start ? (isCamp ? campParts : tripParts)(start, end && end >= start ? end : start) : [];
  const cents = (n: number | undefined) => (n ? String(n / 100) : "");
  const area = field.replace("h-[52px]", "min-h-[104px] py-3");

  return (
    // Submit by hand so a "fix this" message doesn't wipe what the leader typed (a plain form action resets the form).
    <form
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="flex flex-col gap-4"
    >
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
                <input type="radio" name="event_type" value={t.id} checked={type === t.id} onChange={() => setType(t.id)} className="peer sr-only" />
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
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>
            Start time (optional)
            <input name="starts_at" type="time" defaultValue={hhmm(event?.starts_at)} className={field} />
          </label>
          <label className={labelCls}>
            End time (optional)
            <input name="ends_at" type="time" defaultValue={hhmm(event?.ends_at)} className={field} />
          </label>
        </div>
        {parts.length > 1 ? (
          <p className="m-0 text-[14px] text-sa-gray">
            {isCamp ? `Leaders will tick Day and Night for each of the ${Math.ceil(parts.length / 2)} days.` : `Adults will sign up for: ${parts.join(" · ")}`}
          </p>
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

      {isCamp ? (
        <Card className="flex flex-col gap-4 p-4">
          <div>
            <div className="text-[18px] font-bold">Camp prices and dates</div>
            <div className="text-[14px] text-sa-gray">Families pay on the council&apos;s Parent Portal. Parents see these on the sign-up link.</div>
          </div>
          <input type="hidden" name="free" value="on" />
          <input type="hidden" name="cost" value="" />
          <input type="hidden" name="outside" value="" />
          <div className="grid grid-cols-2 gap-3">
            <Money name="deposit" label="Deposit" value={cents(camp?.deposit_cents)} placeholder="70" />
            <label className={labelCls}>
              Deposit due
              <input name="deposit_due" type="date" defaultValue={camp?.deposit_due ?? ""} className={field} />
            </label>
            <Money name="early" label="Early price" value={cents(camp?.early_cents)} placeholder="670" />
            <label className={labelCls}>
              Early price if paid in full by
              <input name="early_by" type="date" defaultValue={camp?.early_by ?? ""} className={field} />
            </label>
            <Money name="regular" label="Regular price" value={cents(camp?.regular_cents)} placeholder="695" />
            <Money name="tte" label="Trail to Eagle extra" value={cents(camp?.tte_cents)} placeholder="0" />
            <label className={labelCls}>
              Merit badge picks open
              <input name="badges_open_on" type="date" defaultValue={camp?.badges_open_on ?? ""} className={field} />
            </label>
            <label className={labelCls}>
              Merit badge picks due (optional)
              <input name="picks_due" type="date" defaultValue={camp?.picks_due ?? ""} className={field} />
            </label>
            <label className={labelCls}>
              Sign up by (optional)
              <input name="signup_deadline" type="date" max={end || undefined} defaultValue={event?.signup_deadline ?? ""} className={field} />
            </label>
          </div>
          <input type="hidden" name="max_scouts" value="" />
        </Card>
      ) : (
      <Card className="flex flex-col gap-4 p-4">
        <label className="flex min-h-12 items-center justify-between gap-3 text-[17px] font-semibold">
          Free event
          <input type="checkbox" name="free" checked={free} onChange={(e) => setFree(e.target.checked)} className="h-7 w-12 cursor-pointer appearance-none rounded-full bg-line transition before:block before:h-6 before:w-6 before:translate-x-0.5 before:translate-y-0.5 before:rounded-full before:bg-surface before:shadow before:transition checked:bg-ok checked:before:translate-x-[22px]" />
        </label>
        {!free ? (
          <>
            <label className={labelCls}>
              Paid to the troop, per scout
              <span className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[17px] text-sa-gray">$</span>
                <input name="cost" inputMode="decimal" defaultValue={event && event.cost_cents ? String(event.cost_cents / 100) : ""} placeholder="0" className={field + " pl-8"} />
              </span>
              <span className="text-[14px] text-sa-gray">Parents pay this by Venmo, Zelle, cash or check, and you track it here.</span>
            </label>
            <label className={labelCls}>
              Paid somewhere else, per scout (optional)
              <span className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[17px] text-sa-gray">$</span>
                <input name="outside" inputMode="decimal" value={outside} onChange={(e) => setOutside(e.target.value)} placeholder="0" className={field + " pl-8"} />
              </span>
              <span className="text-[14px] text-sa-gray">A ticket at the door or a council fee. Parents see it; the site doesn&apos;t track it.</span>
            </label>
            {outside.replace(/[$,\s0.]/g, "") ? (
              <>
                <label className={labelCls}>
                  Where it&apos;s paid
                  <input name="outside_payee" required maxLength={80} defaultValue={event?.outside_payee ?? ""} placeholder="At the box office, or On the council website" className={field} />
                </label>
                <label className={labelCls}>
                  Link to pay or register (optional)
                  <input name="outside_url" type="url" maxLength={300} defaultValue={event?.outside_url ?? ""} placeholder="https://" className={field} />
                </label>
              </>
            ) : null}
          </>
        ) : (
          <>
            <input type="hidden" name="cost" value="" />
            <input type="hidden" name="outside" value="" />
          </>
        )}
        <label className="flex min-h-12 items-center gap-3 text-[16px]">
          <input type="checkbox" name="guests_allowed" defaultChecked={event?.guests_allowed ?? false} className="h-6 w-6 accent-sa-blue" />
          <span>
            <strong>Family members can come</strong>
            <span className="block text-[14px] text-sa-gray">Parents say how many are coming (like a parent or sibling) when they sign up. Counted only, not charged.</span>
          </span>
        </label>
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
      )}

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
      <button type="submit" disabled={pending} aria-busy={pending} className={btn.primary}>
        {pending ? "Saving…" : event?.id ? "Save changes" : "Create event"}
      </button>
    </form>
  );
}

function Money({ name, label, value, placeholder }: { name: string; label: string; value: string; placeholder: string }) {
  return (
    <label className={labelCls}>
      {label}
      <span className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[17px] text-sa-gray">$</span>
        <input name={name} inputMode="decimal" defaultValue={value} placeholder={placeholder} className={field + " pl-8"} />
      </span>
    </label>
  );
}
