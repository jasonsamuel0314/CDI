import { TopBar, UnitFooter } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <TopBar subtitle="Stony Point, NY" />
      <main className="mx-auto max-w-[520px] px-6 pt-16 text-center">
        <h1 className="text-[28px] font-extrabold">We can&apos;t find that event</h1>
        <p className="text-[17px] text-sa-gray">
          Check that you opened the whole link from the Scoutbook message, or ask a troop leader for a new one.
        </p>
        <UnitFooter />
      </main>
    </>
  );
}
