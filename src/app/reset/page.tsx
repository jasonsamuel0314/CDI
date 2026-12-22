import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";
import { AuthShell } from "@/components/auth-shell";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage() {
  const account = await getAccount();
  if (!account) redirect("/login?error=link");
  return (
    <AuthShell title="Choose a new password" sub={<>Signed in as <strong className="text-ink">{account.email}</strong></>}>
      <ResetForm />
    </AuthShell>
  );
}
