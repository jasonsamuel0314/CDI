import { Link2Off } from "lucide-react";
import { TopBar, UnitFooter } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <TopBar subtitle="Summer camp" />
      <main className="mx-auto flex max-w-[520px] flex-col items-center gap-4 px-6 pb-10 pt-16 text-center">
        <span className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-surface text-sa-blue">
          <Link2Off size={42} strokeWidth={1.8} aria-hidden />
        </span>
        <h1 className="m-0 text-[28px] font-extrabold tracking-tight">This camp page link isn&apos;t active</h1>
        <p className="m-0 text-[17px] leading-relaxed text-sa-gray">
          It may have been replaced with a new one. Message the troop leaders through Scoutbook and they&apos;ll send you the current link.
        </p>
        <UnitFooter />
      </main>
    </>
  );
}
