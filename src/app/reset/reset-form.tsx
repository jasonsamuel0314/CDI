"use client";

import { useActionState } from "react";
import { setNewPassword } from "@/app/auth-actions";
import { PasswordField, SubmitButton } from "@/components/form";
import { ErrorNote } from "@/components/ui";

export function ResetForm() {
  const [state, action] = useActionState(setNewPassword, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <PasswordField label="New password" autoComplete="new-password" checklist />
      <PasswordField name="confirm" label="Type it again" autoComplete="new-password" />
      <ErrorNote>{state.error}</ErrorNote>
      <SubmitButton pendingText="Saving…">Save password</SubmitButton>
    </form>
  );
}
