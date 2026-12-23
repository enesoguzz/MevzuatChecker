import { CONFIG_VENDORS } from "@uyumkontrol/config-parser";
import { ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { CheckActionForm } from "@/components/check/check-action-form";
import { canWriteChecks, getMemberContext } from "@/server/org";
import { createScanAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewScanPage() {
  const ctx = await getMemberContext();
  if (!ctx || !canWriteChecks(ctx.role)) notFound();
  const t = await getTranslations("Scan");
  const field = "flex flex-col gap-1.5 text-sm font-medium";
  const input = "h-10 rounded-md border bg-white px-3 text-sm font-normal";
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight">{t("new.title")}</h1>
      <p className="mb-6 text-sm text-muted-foreground">{t("new.subtitle")}</p>
      <div className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
        <CheckActionForm
          action={createScanAction}
          submitLabel={t("new.submit")}
          className="flex flex-col gap-5"
          testId="scan-upload"
        >
          <label className={field}>
            {t("new.file")}
            <input
              type="file"
              name="file"
              required
              accept=".txt,.conf,.cfg,.log,.config,text/plain"
              className="rounded-md border p-2 text-sm font-normal file:mr-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-1.5"
            />
            <span className="text-xs font-normal text-muted-foreground">{t("new.fileHint")}</span>
          </label>
          <label className={field}>
            {t("new.vendor")}
            <select name="vendor" className={input}>
              <option value="">{t("new.auto")}</option>
              {CONFIG_VENDORS.map((v) => (
                <option key={v} value={v}>
                  {t(`vendor.${v}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            {t("new.reference")}
            <input name="reference" maxLength={120} className={input} />
          </label>
          <p className="flex gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
            <ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
            {t("new.privacy")}
          </p>
        </CheckActionForm>
      </div>
    </div>
  );
}
