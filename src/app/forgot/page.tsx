"use client";

import Link from "next/link";
import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { forgotPassword } from "@/app/auth-actions";
import { Emblem } from "@/components/emblem";
import { SubmitButton } from "@/components/form";
import { ErrorNote, btn, field, labelCls } from "@/components/ui";

export default function ForgotPage() {
  const [state, action] = useActionState(forgotPassword, {});
  return (
    <main className="anim-fade-up mx-auto flex min-h-dvh max-w-[460px] flex-col justify-center gap-5 px-6 py-10">
      <Link href="/" className="self-start"><Emblem size={52} /></Link>
      <h1 className="m-0 text-[30px] font-extrabold leading-tight tracking-tight">Reset your password</h1>
      <div className="glass-strong shadow-float flex flex-col gap-4 rounded-3xl p-5">
        {state.ok ? (
          <div role="status" className="flex flex-col items-center gap-3 text-center">
            <span className="anim-pop flex h-16 w-16 items-center justify-center rounded-full bg-ok text-white">
              <MailCheck size={32} aria-hidden />
            </span>
            <p className="m-0 text-[16px] leading-relaxed">
              If <strong>{state.message}</strong> has a leader account, a reset link is on its way. It works for 24 hours.
            </p>
            <p className="m-0 text-[15px] text-sa-gray">No email after a few minutes? Check spam, or ask an admin to send you a link.</p>
          </div>
        ) : (
          <form action={action} className="flex flex-col gap-4">
            <p className="m-0 text-[16px] text-sa-gray">Enter the email you registered with. We&apos;ll send you a link to choose a new password.</p>
            <label className={labelCls}>
              Email
              <input name="email" type="email" autoComplete="email" inputMode="email" required className={field} />
            </label>
            <ErrorNote>{state.error}</ErrorNote>
            <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
          </form>
        )}
      </div>
      <Link href="/login" className={btn.quiet}>Back to sign in</Link>
    </main>
  );
}
