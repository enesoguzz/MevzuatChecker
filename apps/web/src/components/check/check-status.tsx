import type { CheckStatus } from "@uyumkontrol/db";
import { cn } from "@/lib/utils";

const STYLE: Record<CheckStatus, string> = {
  planned: "border-slate-300 bg-white text-slate-700",
  applied: "border-emerald-300 bg-emerald-50 text-emerald-800",
  cancelled: "border-slate-200 bg-slate-100 text-slate-500 line-through",
};

export function CheckStatusChip({ status, label }: { status: CheckStatus; label: string }) {
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex w-fit rounded-full border px-2.5 py-0.5 text-xs font-medium",
        STYLE[status],
      )}
    >
      {label}
    </span>
  );
}
