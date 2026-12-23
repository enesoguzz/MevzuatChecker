import { ChevronRight, FileSearch } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { DeviceIcon } from "@/components/check/device-icon";
import { checkPaths, getWizardCatalog } from "@/server/wizard";

export const dynamic = "force-dynamic";

/** Başlangıç ekranı: tüm işlemler cihaz başlıkları altında, tek tıkla seçilir. */
export default async function StartPage() {
  const t = await getTranslations("Check");
  const devices = (await getWizardCatalog()).filter((d) => d.operations.length > 0);
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">{t("start.title")}</h1>
      <p className="mt-1 mb-6 text-muted-foreground">{t("start.subtitle")}</p>
      {devices.length === 0 && <p>{t("start.empty")}</p>}
      <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
        {devices.map((d) => (
          <section
            key={d.id}
            className="overflow-hidden rounded-2xl border bg-white"
            data-testid={`device-${d.code}`}
          >
            <h2 className="flex items-center gap-3 px-4 pt-4 pb-3 text-lg font-semibold">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <DeviceIcon code={d.code} className="size-5" />
              </span>
              {d.name}
            </h2>
            <ul className="divide-y border-t">
              {[...d.operations]
                .sort((a, b) => Number(b.publishedRuleCount > 0) - Number(a.publishedRuleCount > 0))
                .map((op) => (
                  <li key={op.id}>
                    <Link
                      href={checkPaths.params(d.code, op.code)}
                      data-testid={`operation-${op.code}`}
                      className="flex min-h-13 items-center gap-3 px-4 py-3 transition hover:bg-primary/5 hover:text-primary"
                    >
                      <span className="flex-1">
                        <span className="block font-medium">{op.name}</span>
                        {op.publishedRuleCount === 0 && (
                          <span className="block text-xs text-muted-foreground">
                            {t("start.noRules")}
                          </span>
                        )}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden />
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      <Link
        href="/taramalar"
        className="mt-4 flex items-center gap-4 rounded-2xl border bg-white p-4 transition hover:border-primary/50 hover:bg-primary/5"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <FileSearch className="size-5" aria-hidden />
        </span>
        <span className="flex-1">
          <span className="block font-semibold">{t("start.scanTitle")}</span>
          <span className="block text-sm text-muted-foreground">{t("start.scanBody")}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden />
      </Link>
    </>
  );
}
