import { ArrowLeft, ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrgProfileInput } from "@uyumkontrol/content";
import { DeviceIcon } from "@/components/check/device-icon";
import { ParamFields } from "@/components/check/param-fields";
import { Stepper } from "@/components/check/stepper";
import { Button } from "@/components/ui/button";
import { getMemberContext } from "@/server/org";
import { checkPaths, findOperation } from "@/server/wizard";

export const dynamic = "force-dynamic";

const toLists = (sp: Record<string, string | string[] | undefined>) =>
  Object.fromEntries(
    Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v : v === undefined ? [] : [v]]),
  );

export default async function ParamsStep({
  params,
  searchParams,
}: {
  params: Promise<{ cihaz: string; islem: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { cihaz, islem } = await params;
  const found = await findOperation(cihaz, islem);
  const ctx = await getMemberContext();
  if (!found || !ctx) notFound();
  const { device, op } = found;
  const t = await getTranslations("Check");
  const profile = await getOrgProfileInput(ctx.db);

  return (
    <>
      <Stepper
        current={3}
        hrefs={{ 1: checkPaths.devices(), 2: checkPaths.operations(device.code) }}
      />
      <div className="mb-6 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-slate-900 text-white">
          <DeviceIcon code={device.code} className="size-6" />
        </span>
        <div>
          <p className="text-sm text-muted-foreground">{device.name}</p>
          <h1 className="text-2xl font-bold tracking-tight">
            {t("params.title", { operation: op.name })}
          </h1>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">{t("params.subtitle")}</p>

      <form
        method="get"
        action={checkPaths.result(device.code, op.code)}
        className="flex flex-col gap-5"
        data-testid="check-form"
        data-check-form=""
      >
        {op.parameters.length === 0 ? (
          <p className="rounded-xl border bg-white p-5 text-sm">{t("params.noParams")}</p>
        ) : (
          <ParamFields parameters={op.parameters} values={toLists(await searchParams)} />
        )}
        <div className="flex flex-col gap-1 rounded-xl border border-dashed bg-white/60 p-4 text-xs text-muted-foreground">
          <p>{t("params.org", { org: ctx.org.name })}</p>
          <p>
            {profile.regulations.length
              ? t("params.orgRegs", { regs: profile.regulations.join(", ") })
              : t("params.noRegs")}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={checkPaths.operations(device.code)}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t("params.back")}
          </Link>
          <Button type="submit" size="lg">
            {t("params.submit")}
            <ArrowRight aria-hidden />
          </Button>
        </div>
      </form>
    </>
  );
}
