import { CONFIG_VENDORS } from "@uyumkontrol/config-parser";
import { listScans } from "@uyumkontrol/content";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckActionForm } from "@/components/check/check-action-form";
import { OutcomeChip } from "@/components/check/outcome";
import { canWriteChecks, getMemberContext } from "@/server/org";
import { createScanAction } from "./actions";

export const dynamic = "force-dynamic";

/** Config tarama: yükleme formu ve önceki taramalar tek ekranda. */
export default async function ScansPage() {
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const t = await getTranslations("Scan");
  const tOutcome = await getTranslations("Outcome");
  const format = await getFormatter();
  const { total, rows } = await listScans(ctx.db);
  const input = "h-10 rounded-lg border bg-white px-3 font-normal";

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold tracking-tight">{t("new.title")}</h1>
      <p className="mt-1 mb-6 text-muted-foreground">{t("new.subtitle")}</p>
      {canWriteChecks(ctx.role) && (
        <div className="rounded-2xl border bg-white p-4 sm:p-6">
          <CheckActionForm
            action={createScanAction}
            submitLabel={t("new.submit")}
            size="lg"
            className="flex flex-col gap-4"
            testId="scan-upload"
          >
            <label className="flex flex-col gap-2 font-semibold">
              {t("new.file")}
              <input
                type="file"
                name="file"
                required
                accept=".txt,.conf,.cfg,.log,.config,text/plain"
                className="w-full cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-sm font-normal file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-primary/10 file:px-4 file:py-2 file:font-medium file:text-primary hover:border-primary/60"
              />
              <span className="text-sm font-normal text-muted-foreground">{t("new.fileHint")}</span>
            </label>
            <p className="flex gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
              {t("new.privacy")}
            </p>
            <details className="text-sm">
              <summary className="w-fit cursor-pointer font-medium text-primary">
                {t("new.options")}
              </summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 font-medium">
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
                <label className="flex flex-col gap-1.5 font-medium">
                  {t("new.reference")}
                  <input name="reference" maxLength={120} className={input} />
                </label>
              </div>
            </details>
          </CheckActionForm>
        </div>
      )}

      <h2 className="mt-8 mb-3 text-lg font-semibold">{t("list.title")}</h2>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{t("list.empty")}</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-white">
          {rows.map((r) => (
            <li key={r.id} data-testid="scan-row">
              <Link
                href={`/taramalar/${r.id}`}
                className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 sm:px-5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-all">
                    {r.hostname ?? t("unnamed")}
                  </span>
                  <span className="block text-sm break-words text-muted-foreground">
                    {[
                      t(`vendor.${r.vendor}` as "vendor.fortios"),
                      format.dateTime(r.createdAt, { dateStyle: "medium", timeStyle: "short" }),
                      r.user.name,
                      r.reference,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {r.overallStatus ? (
                  <OutcomeChip value={r.overallStatus} label={tOutcome(r.overallStatus)} />
                ) : (
                  <span className="text-sm font-medium text-primary">{t("list.pending")}</span>
                )}
                <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {total > rows.length && (
        <p className="mt-3 text-sm text-muted-foreground">
          {t("list.truncated", { shown: rows.length, total })}
        </p>
      )}
    </div>
  );
}
