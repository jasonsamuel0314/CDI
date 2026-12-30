import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Wallet } from "lucide-react";
import { createPublicClient } from "@/lib/supabase/server";
import { TopBar, UnitFooter, Card } from "@/components/ui";
import { FeeView, type PublicFee } from "./fee-view";

export const metadata: Metadata = { title: "Troop fee", robots: { index: false, follow: false } };

export default async function PublicFeePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{4,40}$/.test(code)) notFound();
  const { data } = await createPublicClient().rpc("public_fee", { p_code: code });
  const fee = data as PublicFee | null;
  if (!fee) notFound();

  if (fee.state !== "open") {
    return (
      <>
        <TopBar subtitle={fee.troop_place} />
        <main className="anim-fade-up mx-auto flex max-w-[520px] flex-col items-center gap-4 px-6 pb-10 pt-16 text-center">
          <span className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-surface text-sa-blue shadow-[0_12px_32px_rgba(0,63,135,.15)]">
            <Wallet size={42} strokeWidth={1.8} aria-hidden />
          </span>
          <h1 className="m-0 text-[30px] font-extrabold tracking-tight">{fee.name} is closed</h1>
          <Card className="w-full p-5 text-left">
            <div className="text-[16px] font-bold text-sa-blue">Still owe the fee, or have a question?</div>
            <div className="mt-1 text-[16px] leading-relaxed">Message the troop leaders through Scoutbook, and they&apos;ll sort it out with you.</div>
          </Card>
          <UnitFooter />
        </main>
      </>
    );
  }
  return <FeeView code={code} fee={fee} />;
}
