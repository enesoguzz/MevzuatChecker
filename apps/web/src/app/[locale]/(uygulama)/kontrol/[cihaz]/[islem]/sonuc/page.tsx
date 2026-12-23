import { runCheck } from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import { Save } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckActionForm } from "@/components/check/check-action-form";
import { ResultView, articleIds } from "@/components/check/result-view";
import { Stepper } from "@/components/check/stepper";
import { loadArticleDetails } from "@/server/articles";
import { canWriteChecks, getMemberContext } from "@/server/org";
import { PARAM_PREFIX, parseTrialParams } from "@/server/rule-trial";
import { checkPaths, findOperation, isDemoContent } from "@/server/wizard";
import { saveCheckAction } from "../../../../actions";

export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

function queryString(sp: SP): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (!k.startsWith(PARAM_PREFIX)) continue;
    for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) q.append(k, x);
  }
  return q.toString();
}

export default async function ResultStep({
  params,
  searchParams,
}: {
  params: Promise<{ cihaz: string; islem: string }>;
  searchParams: Promise<SP>;
}) {
  const { cihaz, islem } = await params;
  const sp = await searchParams;
  const found = await findOperation(cihaz, islem);
  const ctx = await getMemberContext();
  if (!found || !ctx) notFound();
  const { device, op } = found;
  const t = await getTranslations("Check.result");
  const qs = queryString(sp);
  const editHref = `${checkPaths.params(device.code, op.code)}${qs ? `?${qs}` : ""}`;
  const hrefs = {
    1: checkPaths.devices(),
    2: checkPaths.operations(device.code),
    3: editHref,
  };

  const run = await runCheck(getPrisma(), ctx.db, {
    operationId: op.id,
    params: parseTrialParams(op.parameters, sp),
  });

  if (!run.ok) {
    const labels = new Map(op.parameters.map((p) => [p.key, p.label]));
    return (
      <>
        <Stepper current={4} hrefs={hrefs} />
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-900"
        >
          {run.error === "operation_not_found" ? (
            <p>{t("notFound")}</p>
          ) : (
            <>
              <p className="mb-2 font-medium">{t("invalid")}</p>
              <ul className="list-disc pl-5" data-testid="param-errors">
                {run.paramErrors.map((e) => (
                  <li key={`${e.key}-${e.code}`}>
                    {labels.get(e.key) ?? e.key}:{" "}
                    {t(`paramErrors.${e.code}` as "paramErrors.required")}
                  </li>
                ))}
              </ul>
            </>
          )}
          <Link href={editHref} className="mt-3 inline-block font-medium underline">
            {t("edit")}
          </Link>
        </div>
      </>
    );
  }

  const details = await loadArticleDetails(articleIds(run.stored));
  const hidden = Object.entries(sp).flatMap(([k, v]) =>
    k.startsWith(PARAM_PREFIX)
      ? (Array.isArray(v) ? v : v === undefined ? [] : [v]).map((x, i) => (
          <input key={`${k}-${i}`} type="hidden" name={k} value={x} />
        ))
      : [],
  );

  return (
    <>
      <Stepper current={4} hrefs={hrefs} />
      <h1 className="sr-only">{t("title")}</h1>
      <ResultView stored={run.stored} details={details} editHref={editHref} demo={isDemoContent()}>
        {canWriteChecks(ctx.role) && (
          <div className="mt-4 rounded-xl border bg-white p-4">
            <CheckActionForm
              action={saveCheckAction}
              submitLabel={
                <>
                  <Save aria-hidden />
                  {t("save")}
                </>
              }
              testId="save-check"
              className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
            >
              <input type="hidden" name="operationId" value={op.id} />
              {hidden}
              <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm">
                <span className="font-medium">{t("reference")}</span>
                <input
                  name="reference"
                  maxLength={120}
                  placeholder={t("referencePlaceholder")}
                  className="h-9 rounded-md border px-3"
                />
              </label>
            </CheckActionForm>
            <p className="mt-2 text-xs text-muted-foreground">{t("saveHint")}</p>
          </div>
        )}
      </ResultView>
    </>
  );
}
