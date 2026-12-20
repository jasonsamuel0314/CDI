import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Hourglass, Ban } from "lucide-react";
import { getAccount } from "@/lib/auth";
import { signOut } from "@/app/auth-actions";
import { AuthShell } from "@/components/auth-shell";
import { btn } from "@/components/ui";

export const metadata: Metadata = { title: "Waiting for approval" };

export default async function PendingPage() {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.status === "active") redirect("/leader");
  const disabled = account.status === "disabled";
  return (
    <AuthShell title={disabled ? "Account turned off" : "Thanks for registering!"}>
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-pending-bg text-pending">
          {disabled ? <Ban size={30} aria-hidden /> : <Hourglass size={30} aria-hidden />}
        </span>
        <p className="m-0 text-[17px] leading-relaxed">
          {disabled
            ? "An admin has turned off this account. Message a troop admin if you think this is a mistake."
            : "Your email is confirmed. An admin needs to approve your account before you can see trips. We'll let you in as soon as they do; check back later."}
        </p>
        <p className="m-0 text-[15px] text-sa-gray">{account.name} · {account.email}</p>
      </div>
      <form action={signOut}>
        <button type="submit" className={btn.secondary + " w-full"}>Sign out</button>
      </form>
    </AuthShell>
  );
}
