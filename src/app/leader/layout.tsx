import Link from "next/link";
import { CircleHelp } from "lucide-react";
import { requireLeader } from "@/lib/auth";
import { TopBar } from "@/components/ui";
import { LeaderNav } from "./nav";
import { InstallPrompt } from "./install-prompt";
import { Tour } from "./tour";

export default async function LeaderLayout({ children }: { children: React.ReactNode }) {
  const me = await requireLeader();
  return (
    <>
      <TopBar
        subtitle={`Leaders · ${me.name.split(" ")[0]}`}
        right={
          <Link href="/help" aria-label="Help" data-tour="help" className="flex h-11 w-11 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue">
            <CircleHelp size={24} aria-hidden />
          </Link>
        }
      />
      <div className="mx-auto max-w-[720px] px-4 pb-36 pt-5">
        <InstallPrompt />
        {children}
      </div>
      <LeaderNav />
      <Tour />
    </>
  );
}
