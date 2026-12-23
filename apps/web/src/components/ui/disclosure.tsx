import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Açılır bölüm (<details>): ayrıntılar istenene kadar gizli kalır, JS gerekmez. */
export function Disclosure({
  summary,
  children,
  open,
  className,
  bodyClassName,
  testId,
  ...data
}: {
  summary: ReactNode;
  children: ReactNode;
  open?: boolean;
  className?: string;
  bodyClassName?: string;
  testId?: string;
} & { [key: `data-${string}`]: string | undefined }) {
  return (
    <details
      open={open}
      className={cn("group/disclosure rounded-2xl border bg-white", className)}
      data-testid={testId}
      {...data}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3.5 outline-none select-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-ring sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{summary}</span>
        <ChevronDown
          className="size-5 shrink-0 text-slate-400 transition group-open/disclosure:rotate-180"
          aria-hidden
        />
      </summary>
      <div className={cn("border-t px-4 py-4 sm:px-5", bodyClassName)}>{children}</div>
    </details>
  );
}
