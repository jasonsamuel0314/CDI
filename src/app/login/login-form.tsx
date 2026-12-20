"use client";

import { useActionState } from "react";
import { signIn } from "@/app/auth-actions";
import { PasswordField, SubmitButton } from "@/components/form";
import { ErrorNote, field, labelCls } from "@/components/ui";

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [state, action] = useActionState(signIn, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      {linkError && !state.error ? (
        <ErrorNote>That email link has expired or was already used. Sign in, or ask for a new link.</ErrorNote>
      ) : null}
      <input type="hidden" name="next" value={next} />
      <label className={labelCls}>
        Email
        <input name="email" type="email" autoComplete="email" inputMode="email" required className={field} />
      </label>
      <PasswordField />
      <ErrorNote>{state.error}</ErrorNote>
      <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
