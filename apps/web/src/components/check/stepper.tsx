import { Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { cn } from "@/lib/utils";

const STEPS = ["device", "operation", "params", "result"] as const;

/** Sihirbaz adımları. Tamamlanan adımlar geri dönüş bağlantısıdır. */
export async function Stepper({
  current,
  hrefs,
}: {
  current: 1 | 2 | 3 | 4;
  hrefs: Partial<Record<1 | 2 | 3, string>>;
}) {
  const t = await getTranslations("Check");
  return (
    <ol className="mb-6 grid grid-cols-4 gap-2" aria-label={t("stepLabel", { n: current })}>
      {STEPS.map((key, i) => {
        const n = (i + 1) as 1 | 2 | 3 | 4;
        const done = n < current;
        const active = n === current;
        const href = done ? hrefs[n as 1 | 2 | 3] : undefined;
        const inner = (
          <>
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                done && "border-emerald-600 bg-emerald-600 text-white",
                active && "border-slate-900 bg-slate-900 text-white",
                !done && !active && "bg-white text-muted-foreground",
              )}
            >
              {done ? <Check className="size-4" aria-hidden /> : n}
            </span>
            <span
              className={cn(
                "hidden truncate text-sm sm:inline",
                active ? "font-semibold" : "text-muted-foreground",
              )}
            >
              {t(`steps.${key}`)}
            </span>
          </>
        );
        return (
          <li
            key={key}
            aria-current={active ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 border-t-4 pt-2",
              done ? "border-emerald-600" : active ? "border-slate-900" : "border-slate-200",
            )}
          >
            {href ? (
              <Link href={href} className="flex min-w-0 items-center gap-2 hover:underline">
                {inner}
              </Link>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ol>
  );
}
