import { INTERFACE_ZONES, VLAN_PURPOSES, type ConfigQuestion } from "@uyumkontrol/config-parser";
import { getScan, scanQuestions } from "@uyumkontrol/content";
import { ArrowLeft, Download } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckActionForm } from "@/components/check/check-action-form";
import { ScanResultView } from "@/components/scan/scan-result";
import { canWriteChecks, getMemberContext } from "@/server/org";
import { ANSWER_PREFIX } from "@/server/scan";
import { isDemoContent } from "@/server/wizard";
import { completeScanAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function ScanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const scan = await getScan(ctx.db, id);
  if (!scan) notFound();
  const t = await getTranslations("Scan");
  const format = await getFormatter();

  return (
    <>
      <Link
        href="/taramalar"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight break-all">
            {scan.hostname ?? t("unnamed")}
            {scan.reference && (
              <span className="ml-2 font-mono text-base font-normal text-muted-foreground">
                {scan.reference}
              </span>
            )}
          </h1>
          <p className="text-sm break-all text-muted-foreground">
            {t(`vendor.${scan.vendor}` as "vendor.fortios")}
            {scan.osVersion && ` ${scan.osVersion}`} · {scan.fileName}
          </p>
          <p className="text-sm text-muted-foreground">
            {scan.user.name} ·{" "}
            {format.dateTime(scan.createdAt, { dateStyle: "medium", timeStyle: "short" })}
          </p>
        </div>
        <a
          href={`/api/tarama/${scan.id}`}
          className="inline-flex items-center gap-1.5 rounded-md border bg-white px-3 py-1.5 text-sm font-medium hover:bg-accent"
          title={`SHA-256 ${scan.maskedSha256}`}
          data-testid="masked-download"
        >
          <Download className="size-4" aria-hidden />
          {t("download")}
        </a>
      </div>
      {scan.stored ? (
        <ScanResultView
          stored={scan.stored}
          demo={isDemoContent()}
          reportHref={`/api/tarama/${scan.id}/rapor?dil=${await getLocale()}`}
        />
      ) : canWriteChecks(ctx.role) ? (
        <Questions scanId={scan.id} questions={scanQuestions(scan)} />
      ) : (
        <p className="rounded-xl border bg-white p-6 text-sm">{t("questions.readOnly")}</p>
      )}
    </>
  );
}

async function Questions({ scanId, questions }: { scanId: string; questions: ConfigQuestion[] }) {
  const t = await getTranslations("Scan");
  return (
    <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold">
        {questions.length > 0 ? t("questions.title") : t("questions.none")}
      </h2>
      {questions.length > 0 && (
        <p className="mb-4 text-sm text-muted-foreground">{t("questions.subtitle")}</p>
      )}
      <CheckActionForm
        action={completeScanAction}
        submitLabel={t("questions.submit")}
        testId="scan-questions"
        className="flex flex-col gap-5"
      >
        <input type="hidden" name="scanId" value={scanId} />
        {questions.length > 0 && (
          <div className="divide-y rounded-lg border">
            {questions.map((q) => (
              <label
                key={q.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <span className="min-w-0">
                  <span className="font-medium break-all">
                    {q.kind === "vlan" ? t("questions.vlan", { name: q.name }) : q.name}
                  </span>
                  {q.detail && <span className="text-muted-foreground"> · {q.detail}</span>}
                  <span className="block text-xs text-muted-foreground">
                    {t("questions.usedBy", { count: q.usedBy })}
                    {q.suggested && ` · ${t("questions.fromConfig")}`}
                  </span>
                </span>
                <select
                  name={ANSWER_PREFIX + q.id}
                  defaultValue={q.suggested ?? ""}
                  className="h-9 rounded-md border bg-white px-2 text-sm"
                >
                  <option value="">{t("questions.unknown")}</option>
                  {q.kind === "vlan"
                    ? VLAN_PURPOSES.map((v) => (
                        <option key={v} value={v}>
                          {t(`vlanPurpose.${v}`)}
                        </option>
                      ))
                    : INTERFACE_ZONES.map((v) => (
                        <option key={v} value={v}>
                          {t(`zone.${v}`)}
                        </option>
                      ))}
                </select>
              </label>
            ))}
          </div>
        )}
      </CheckActionForm>
    </section>
  );
}
