import { INTERFACE_ZONES, VLAN_PURPOSES, type ConfigQuestion } from "@uyumkontrol/config-parser";
import { getScan, scanQuestions } from "@uyumkontrol/content";
import { Download } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/check/back-link";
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
    <div className="mx-auto max-w-3xl">
      <BackLink href="/taramalar">{t("back")}</BackLink>
      <h1 className="text-3xl font-bold tracking-tight break-all">
        {scan.hostname ?? t("unnamed")}
      </h1>
      <p className="mt-1 mb-5 text-sm break-words text-muted-foreground">
        {[
          `${t(`vendor.${scan.vendor}` as "vendor.fortios")}${scan.osVersion ? ` ${scan.osVersion}` : ""}`,
          scan.fileName,
          format.dateTime(scan.createdAt, { dateStyle: "medium", timeStyle: "short" }),
          scan.user.name,
          scan.reference,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {scan.stored ? (
        <ScanResultView
          stored={scan.stored}
          demo={isDemoContent()}
          reportHref={`/api/tarama/${scan.id}/rapor?dil=${await getLocale()}`}
        />
      ) : canWriteChecks(ctx.role) ? (
        <Questions scanId={scan.id} questions={scanQuestions(scan)} />
      ) : (
        <p className="rounded-2xl border bg-white p-6">{t("questions.readOnly")}</p>
      )}
      <a
        href={`/api/tarama/${scan.id}`}
        className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:underline"
        title={`SHA-256 ${scan.maskedSha256}`}
        data-testid="masked-download"
      >
        <Download className="size-4" aria-hidden />
        {t("download")}
      </a>
    </div>
  );
}

async function Questions({ scanId, questions }: { scanId: string; questions: ConfigQuestion[] }) {
  const t = await getTranslations("Scan");
  return (
    <section className="rounded-2xl border bg-white p-4 sm:p-6">
      <h2 className="text-lg font-semibold">
        {questions.length > 0 ? t("questions.title") : t("questions.none")}
      </h2>
      {questions.length > 0 && (
        <p className="mt-1 mb-4 text-muted-foreground">{t("questions.subtitle")}</p>
      )}
      <CheckActionForm
        action={completeScanAction}
        submitLabel={t("questions.submit")}
        size="lg"
        testId="scan-questions"
        className="flex flex-col gap-5"
      >
        <input type="hidden" name="scanId" value={scanId} />
        {questions.length > 0 && (
          <div className="divide-y border-y">
            {questions.map((q) => (
              <label
                key={q.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <span className="min-w-0">
                  <span className="font-medium break-all">
                    {q.kind === "vlan" ? t("questions.vlan", { name: q.name }) : q.name}
                  </span>
                  {q.detail && <span className="text-muted-foreground"> · {q.detail}</span>}
                  <span className="block text-sm text-muted-foreground">
                    {t("questions.usedBy", { count: q.usedBy })}
                    {q.suggested && ` · ${t("questions.fromConfig")}`}
                  </span>
                </span>
                <select
                  name={ANSWER_PREFIX + q.id}
                  defaultValue={q.suggested ?? ""}
                  className="h-11 w-full rounded-lg border bg-white px-3 sm:w-48"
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
