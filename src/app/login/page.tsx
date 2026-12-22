import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";
import { AuthShell } from "@/components/auth-shell";
import { btn } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Leader sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  if (await getAccount()) redirect("/leader");
  return (
    <AuthShell
      title="Leader sign in"
      sub="Parents don't need an account: use the trip link from Scoutbook."
      footer={
        <>
          <Link href="/forgot" className={btn.quiet}>Forgot your password?</Link>
          <span className="text-sa-gray">
            New leader? <Link href="/register" className="font-semibold text-sa-blue underline-offset-4 hover:underline">Register here</Link>
          </span>
        </>
      }
    >
      <LoginForm next={next ?? ""} linkError={error === "link"} />
    </AuthShell>
  );
}
