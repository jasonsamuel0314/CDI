"use client";

import { useActionState, useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { newCalendarLink, saveProfile, saveTroopSettings } from "@/app/leader/actions";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/form";
import { ErrorNote, btn, field, labelCls } from "@/components/ui";
import type { FormState } from "@/lib/validation";

function Saved({ state }: { state: FormState }) {
  return (
    <>
      <ErrorNote>{state.error}</ErrorNote>
      {state.ok ? <p role="status" className="m-0 text-[15px] font-semibold text-ok">✓ {state.message}</p> : null}
    </>
  );
}

export function PaymentSettings({ venmo, zelle, canEdit }: { venmo: string; zelle: string; canEdit: boolean }) {
  const [state, action] = useActionState(saveTroopSettings, {});
  if (!canEdit) {
    return (
      <div className="flex flex-col gap-2 text-[16px]">
        <div><span className="text-sa-gray">Venmo:</span> <strong>{venmo ? `@${venmo}` : "not set"}</strong></div>
        <div><span className="text-sa-gray">Zelle:</span> <strong>{zelle || "not set"}</strong></div>
        <p className="m-0 text-[14px] text-sa-gray">To keep trip money safe, only an admin can change these.</p>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={labelCls}>
        Venmo username
        <span className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[17px] text-sa-gray">@</span>
          <input name="venmo_username" defaultValue={venmo} maxLength={40} autoCapitalize="none" placeholder="Troop61-StonyPoint" className={field + " pl-8"} />
        </span>
      </label>
      <label className={labelCls}>
        Zelle email or phone
        <input name="zelle_contact" defaultValue={zelle} maxLength={120} className={field} />
      </label>
      <p className="m-0 text-[14px] text-sa-gray">Only admins can change these. Every admin gets an email when they change.</p>
      <Saved state={state} />
      <SubmitButton className={btn.secondary}>Save payment details</SubmitButton>
    </form>
  );
}

export function ProfileForm({ name, phone, email }: { name: string; phone: string; email: string }) {
  const [state, action] = useActionState(saveProfile, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={labelCls}>Name<input name="name" defaultValue={name} required maxLength={100} className={field} /></label>
      <label className={labelCls}>Cell phone<input name="phone" type="tel" defaultValue={phone} maxLength={30} className={field} /></label>
      <p className="m-0 text-[14px] text-sa-gray">Email: {email}. To change it or your password, use &ldquo;Forgot password&rdquo; or ask an admin.</p>
      <Saved state={state} />
      <SubmitButton className={btn.secondary}>Save</SubmitButton>
    </form>
  );
}

export function CalendarLink({ url }: { url: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <code className="break-all rounded-xl bg-soft px-3 py-2 text-[14px]">{url}</code>
      <CopyButton value={url} />
      <ErrorNote>{error}</ErrorNote>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Replace the calendar link? The old one stops working, and families will need to add the new one to their calendar.")) return;
          start(async () => { const r = await newCalendarLink(); if (!r.ok) setError(r.error); });
        }}
        className={btn.quiet}
      >
        <RefreshCw size={16} aria-hidden className="mr-1.5" /> Replace this link
      </button>
      <p className="m-0 text-center text-[14px] text-sa-gray">
        Only needed if the link has been shared with or accessed by people who shouldn&apos;t have it. Replacing it
        turns the old link off; then share the new one in Scoutbook.
      </p>
    </div>
  );
}
