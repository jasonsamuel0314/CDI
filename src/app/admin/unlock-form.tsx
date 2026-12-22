"use client";

import { useActionState } from "react";
import { unlockAdmin } from "./actions";
import { PasswordField, SubmitButton } from "@/components/form";
import { ErrorNote } from "@/components/ui";

export function UnlockForm({ email }: { email: string }) {
  const [state, action] = useActionState(unlockAdmin, {});
  return (
    <form action={action} className="glass-strong shadow-float flex flex-col gap-4 rounded-3xl p-5">
      <input type="hidden" name="username" autoComplete="username" value={email} />
      <PasswordField />
      <ErrorNote>{state.error}</ErrorNote>
      <SubmitButton pendingText="Checking…" className="inline-flex h-14 items-center justify-center rounded-2xl bg-night text-[18px] font-bold text-white disabled:opacity-60">
        Unlock
      </SubmitButton>
    </form>
  );
}
