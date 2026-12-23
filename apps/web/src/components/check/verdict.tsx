import type { OverallStatus } from "@uyumkontrol/shared";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { OUTCOME_STYLE } from "./outcome";

/** Sonucun tek bakışta okunan özeti (kontrol ve tarama ekranlarında ortak). */
export function Verdict({
  value,
  label,
  explain,
  testId,
  children,
}: {
  value: OverallStatus;
  label: string;
  explain: string;
  testId: string;
  children?: ReactNode;
}) {
  const style = OUTCOME_STYLE[value];
  const Icon = style.icon;
  return (
    <section className={cn("rounded-2xl border p-5 sm:p-6", style.panel)}>
      <div className={cn("flex items-start gap-4", style.text)}>
        <Icon className="size-11 shrink-0 sm:size-14" aria-hidden />
        <div className="min-w-0">
          <p
            className="text-3xl font-bold tracking-tight sm:text-4xl"
            data-testid={testId}
            data-outcome={value}
          >
            {label}
          </p>
          <p className="mt-1">{explain}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function DemoNotice({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950">
      {children}
    </p>
  );
}
