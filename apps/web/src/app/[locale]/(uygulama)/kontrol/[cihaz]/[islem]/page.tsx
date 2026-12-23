import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getOrgProfileInput } from "@uyumkontrol/content";
import { BackLink } from "@/components/check/back-link";
import { DeviceIcon } from "@/components/check/device-icon";
import { ParamFields } from "@/components/check/param-fields";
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
    <div className="mx-auto max-w-2xl">
      <BackLink href={checkPaths.start()}>{t("params.back")}</BackLink>
      <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
        <DeviceIcon code={device.code} className="size-4" />
        {device.name}
      </p>
      <h1 className="text-3xl font-bold tracking-tight">{op.name}</h1>
      <p className="mt-1 mb-6 text-muted-foreground">
        {op.parameters.length === 0 ? t("params.noParams") : t("params.subtitle")}
      </p>

      <form
        method="get"
        action={checkPaths.result(device.code, op.code)}
        className="flex flex-col gap-5"
        data-testid="check-form"
        data-check-form=""
      >
        {op.parameters.length > 0 && (
          <ParamFields parameters={op.parameters} values={toLists(await searchParams)} />
        )}
        <Button type="submit" size="lg" className="h-12 text-base">
          {t("params.submit")}
          <ArrowRight aria-hidden />
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          {profile.regulations.length
            ? t("params.orgRegs", { org: ctx.org.name, regs: profile.regulations.join(", ") })
            : t("params.noRegs")}
        </p>
      </form>
    </div>
  );
}
