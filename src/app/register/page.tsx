import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Register as a leader" };

export default function RegisterPage() {
  return (
    <AuthShell
      title="Register as a leader"
      sub="For registered adult leaders only. An admin approves new accounts, usually within a day."
      footer={
        <span className="text-sa-gray">
          Already registered? <Link href="/login" className="font-semibold text-sa-blue underline-offset-4 hover:underline">Sign in</Link>
        </span>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
