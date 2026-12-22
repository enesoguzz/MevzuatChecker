import { ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { DeviceIcon } from "@/components/check/device-icon";
import { Stepper } from "@/components/check/stepper";
import { checkPaths, getWizardCatalog } from "@/server/wizard";

export const dynamic = "force-dynamic";

export default async function DeviceStep() {
  const t = await getTranslations("Check");
  const devices = (await getWizardCatalog()).filter((d) => d.operations.length > 0);
  return (
    <>
      <Stepper current={1} hrefs={{}} />
      <h1 className="text-2xl font-bold tracking-tight">{t("device.title")}</h1>
      <p className="mb-6 text-sm text-muted-foreground">{t("device.subtitle")}</p>
      {devices.length === 0 && <p>{t("device.empty")}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {devices.map((d) => (
          <Link
            key={d.id}
            href={checkPaths.operations(d.code)}
            data-testid={`device-${d.code}`}
            className="group flex items-center gap-4 rounded-2xl border bg-white p-5 shadow-sm transition hover:border-slate-400 hover:shadow-md"
          >
            <span className="flex size-14 items-center justify-center rounded-xl bg-slate-100 text-slate-700 group-hover:bg-slate-900 group-hover:text-white">
              <DeviceIcon code={d.code} className="size-7" />
            </span>
            <span className="flex-1">
              <span className="block text-lg font-semibold">{d.name}</span>
              <span className="text-sm text-muted-foreground">
                {t("device.operations", { count: d.operations.length })}
              </span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        ))}
      </div>
    </>
  );
}
