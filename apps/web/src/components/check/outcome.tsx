import type { OverallStatus } from "@uyumkontrol/shared";
import { CircleAlert, CircleCheck, CircleHelp, CircleX, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** Sonuç renkleri ve simgeleri (tek kaynak). */
export const OUTCOME_STYLE: Record<
  OverallStatus,
  { panel: string; chip: string; bar: string; icon: typeof CircleCheck; text: string }
> = {
  compliant: {
    panel: "border-emerald-300 bg-emerald-50",
    chip: "bg-emerald-600 text-white",
    bar: "bg-emerald-500",
    icon: CircleCheck,
    text: "text-emerald-900",
  },
  conditional: {
    panel: "border-sky-300 bg-sky-50",
    chip: "bg-sky-600 text-white",
    bar: "bg-sky-500",
    icon: CircleAlert,
    text: "text-sky-900",
  },
  risky: {
    panel: "border-amber-300 bg-amber-50",
    chip: "bg-amber-500 text-white",
    bar: "bg-amber-500",
    icon: TriangleAlert,
    text: "text-amber-950",
  },
  non_compliant: {
    panel: "border-red-300 bg-red-50",
    chip: "bg-red-600 text-white",
    bar: "bg-red-600",
    icon: CircleX,
    text: "text-red-950",
  },
  not_evaluated: {
    panel: "border-slate-300 bg-slate-50",
    chip: "bg-slate-500 text-white",
    bar: "bg-slate-400",
    icon: CircleHelp,
    text: "text-slate-900",
  },
};

export function OutcomeChip({
  value,
  label,
  className,
  size = "sm",
}: {
  value: OverallStatus;
  label: string;
  className?: string;
  size?: "sm" | "lg";
}) {
  const s = OUTCOME_STYLE[value];
  const Icon = s.icon;
  return (
    <span
      data-outcome={value}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full font-medium whitespace-nowrap",
        size === "lg" ? "px-4 py-1.5 text-base" : "px-2.5 py-0.5 text-xs",
        s.chip,
        className,
      )}
    >
      <Icon className={size === "lg" ? "size-5" : "size-3.5"} aria-hidden />
      {label}
    </span>
  );
}

/** Sonuç önceliği (kötüden iyiye) — madde bazında en kötü sonucu seçmek için. */
export const OUTCOME_RANK: Record<OverallStatus, number> = {
  non_compliant: 4,
  risky: 3,
  conditional: 2,
  compliant: 1,
  not_evaluated: 0,
};
