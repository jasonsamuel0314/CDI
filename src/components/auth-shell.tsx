import { Emblem } from "./emblem";
import { TROOP_HOME } from "@/lib/brand";
import { ThemeToggle } from "./theme-toggle";
import { UnitFooter } from "./ui";

export function AuthShell({ title, sub, children, footer }: { title: string; sub?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="anim-fade-up mx-auto flex min-h-dvh max-w-[460px] flex-col justify-center gap-5 px-6 py-10">
      <div className="flex items-center justify-between">
      <a href={TROOP_HOME} className="flex items-center gap-3">
        <Emblem size={52} />
        <span className="flex flex-col leading-tight">
          <span className="text-[20px] font-extrabold text-sa-blue">Troop 61</span>
          <span className="text-[14px] text-sa-gray">Leader area</span>
        </span>
      </a>
      <ThemeToggle />
      </div>
      <div>
        <h1 className="m-0 text-[30px] font-extrabold leading-tight tracking-tight">{title}</h1>
        {sub ? <p className="mt-1.5 text-[16px] leading-relaxed text-sa-gray">{sub}</p> : null}
      </div>
      <div className="glass-strong shadow-float flex flex-col gap-4 rounded-3xl p-5">{children}</div>
      {footer ? <div className="flex flex-col items-center gap-1 text-[16px]">{footer}</div> : null}
      <UnitFooter />
    </main>
  );
}
