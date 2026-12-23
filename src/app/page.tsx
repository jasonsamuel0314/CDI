import Link from "next/link";
import { LifeBuoy, LogIn } from "lucide-react";
import { HomeEmblem } from "@/components/emblem";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, UnitFooter, btn } from "@/components/ui";

export default function Home() {
  return (
    <main className="anim-fade-up mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center gap-5 px-6 py-12">
      <div className="flex items-center gap-4">
        <HomeEmblem size={64} />
        <div className="flex-1">
          <h1 className="m-0 text-[30px] font-extrabold leading-tight tracking-tight text-sa-blue">Troop 61 Trips</h1>
          <p className="m-0 text-[16px] text-sa-gray">Stony Point, NY</p>
        </div>
        <ThemeToggle className="self-start" />
      </div>
      <Card className="flex flex-col gap-3 p-5">
        <p className="m-0 text-[17px] leading-relaxed">
          <strong>Parents:</strong> open the trip link your leader shared in Scoutbook to sign up and pay. There is no
          account to create. The trip page also has a button to add all troop events to your calendar.
        </p>
      </Card>
      <Card className="flex flex-col gap-3 p-5">
        <p className="m-0 text-[17px] leading-relaxed">
          <strong>Leaders:</strong> sign in to create trips, see who&apos;s going and confirm payments.
        </p>
        <Link href="/leader" className={btn.primary}>
          <LogIn size={20} aria-hidden /> Leader sign in
        </Link>
        <Link href="/help" className={btn.quiet}>
          <LifeBuoy size={18} aria-hidden className="mr-1.5" /> Help
        </Link>
      </Card>
      <UnitFooter />
    </main>
  );
}
