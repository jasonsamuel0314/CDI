"use client";

import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { register } from "@/app/auth-actions";
import { PasswordField, SubmitButton } from "@/components/form";
import { ErrorNote, field, labelCls } from "@/components/ui";

export function RegisterForm() {
  const [state, action] = useActionState(register, {});
  if (state.ok)
    return (
      <div className="anim-fade-in flex flex-col items-center gap-3 py-2 text-center" role="status">
        <span className="anim-pop flex h-16 w-16 items-center justify-center rounded-full bg-ok text-white">
          <MailCheck size={32} aria-hidden />
        </span>
        <div className="text-[22px] font-extrabold">Check your email</div>
        <p className="m-0 text-[16px] leading-relaxed text-sa-gray">
          We sent a link to <strong className="text-ink">{state.message}</strong>. Tap it to confirm your email. Then an
          admin will approve your account.
        </p>
      </div>
    );
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={labelCls}>
        Full name
        <input name="name" autoComplete="name" required maxLength={100} className={field} />
      </label>
      <label className={labelCls}>
        Email
        <input name="email" type="email" autoComplete="email" inputMode="email" required className={field} />
      </label>
      <label className={labelCls}>
        Cell phone (optional)
        <input name="phone" type="tel" autoComplete="tel" maxLength={30} className={field} />
      </label>
      <label className={labelCls}>
        Scouting America member ID
        <input name="memberId" inputMode="numeric" required maxLength={20} className={field} />
        <span className="text-[13px]">It&apos;s on your membership card and in my.scouting.org.</span>
      </label>
      <PasswordField label="Choose a password" autoComplete="new-password" checklist />
      <PasswordField name="confirm" label="Type it again" autoComplete="new-password" />
      <ErrorNote>{state.error}</ErrorNote>
      <SubmitButton pendingText="Creating account…">Create account</SubmitButton>
    </form>
  );
}
