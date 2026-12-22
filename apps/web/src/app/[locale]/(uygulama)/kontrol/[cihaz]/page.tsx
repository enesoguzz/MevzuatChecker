import { ArrowLeft, ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeviceIcon } from "@/components/check/device-icon";
import { Stepper } from "@/components/check/stepper";
import { checkPaths, findDevice } from "@/server/wizard";

export const dynamic = "force-dynamic";

export default async function OperationStep({ params }: { params: Promise<{ cihaz: string }> }) {
  const { cihaz } = await params;
  const device = await findDevice(cihaz);
  if (!device) notFound();
  const t = await getTranslations("Check");
  return (
    <>
      <Stepper current={2} hrefs={{ 1: checkPaths.devices() }} />
      <div className="mb-6 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-slate-900 text-white">
          <DeviceIcon code={device.code} className="size-6" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t("operation.title", { device: device.name })}
          </h1>
          <p className="text-sm text-muted-foreground">{t("operation.subtitle")}</p>
        </div>
      </div>
      {device.operations.length === 0 && <p>{t("operation.empty")}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {device.operations.map((op) => (
          <Link
            key={op.id}
            href={checkPaths.params(device.code, op.code)}
            data-testid={`operation-${op.code}`}
            className="group flex items-center gap-4 rounded-xl border bg-white p-4 shadow-sm transition hover:border-slate-400 hover:shadow-md"
          >
            <span className="flex-1">
              <span className="block font-semibold">{op.name}</span>
              {op.description && (
                <span className="block text-sm text-muted-foreground">{op.description}</span>
              )}
              <span className="mt-1 block text-xs text-muted-foreground">
                {op.vendor ? `${op.vendor.name} · ` : ""}
                {t("operation.rules", { count: op.publishedRuleCount })}
              </span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        ))}
      </div>
      <Link
        href={checkPaths.devices()}
        className="mt-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("operation.back")}
      </Link>
    </>
  );
}
