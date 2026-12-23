import { EVIDENCE_FILE_TYPES, getCheck } from "@uyumkontrol/content";
import { Download, ExternalLink, StickyNote } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/check/back-link";
import { CheckActionForm } from "@/components/check/check-action-form";
import { CheckStatusChip } from "@/components/check/check-status";
import { ResultView, articleIds } from "@/components/check/result-view";
import { Disclosure } from "@/components/ui/disclosure";
import { loadArticleDetails } from "@/server/articles";
import { canWriteChecks, getMemberContext } from "@/server/org";
import { isDemoContent } from "@/server/wizard";
import { addEvidenceAction, setCheckStatusAction } from "../../actions";

export const dynamic = "force-dynamic";

const ACCEPT = Object.keys(EVIDENCE_FILE_TYPES)
  .map((e) => `.${e}`)
  .join(",");

export default async function CheckDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const check = await getCheck(ctx.db, id);
  if (!check) notFound();
  const t = await getTranslations("Check.detail");
  const tStatus = await getTranslations("Check.status");
  const format = await getFormatter();
  const fmt = (d: Date) => format.dateTime(d, { dateStyle: "medium", timeStyle: "short" });
  const writable = canWriteChecks(ctx.role);
  const [details, audit] = await Promise.all([
    loadArticleDetails(articleIds(check.stored)),
    ctx.db.auditLog.findMany({
      where: { entityId: { in: [check.id, ...check.evidence.map((e) => e.id)] } },
      orderBy: { createdAt: "asc" },
      select: { id: true, action: true, createdAt: true, after: true },
    }),
  ]);

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/kontroller">{t("back")}</BackLink>
      {sp.kaydedildi && (
        <p
          role="status"
          className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-emerald-900"
        >
          {t("saved")}
        </p>
      )}

      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">
            {check.stored.deviceType.name} · {check.stored.operation.name}
          </h1>
          <p className="mt-1 text-sm break-words text-muted-foreground">
            {check.reference && `${check.reference} · `}
            {t("by", { user: check.user.name, date: fmt(check.createdAt) })}
            {check.appliedAt && ` · ${t("appliedAt", { date: fmt(check.appliedAt) })}`}
          </p>
        </div>
        <span data-testid="check-status">
          <CheckStatusChip status={check.status} label={tStatus(check.status)} />
        </span>
      </div>

      <ResultView stored={check.stored} details={details} demo={isDemoContent()}>
        <section className="rounded-2xl border bg-white p-4 sm:p-5" data-testid="evidence">
          <h2 className="mb-3 text-lg font-semibold">{t("evidence")}</h2>
          {check.evidence.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noEvidence")}</p>
          ) : (
            <ul className="flex flex-col gap-3 text-sm">
              {check.evidence.map((e) => (
                <li
                  key={e.id}
                  className="rounded-lg border bg-muted/30 p-3"
                  data-testid="evidence-item"
                >
                  {e.type === "file" ? (
                    <a
                      href={`/api/kanit/${e.id}`}
                      className="inline-flex items-center gap-1 font-medium break-all underline"
                      data-testid="evidence-file"
                    >
                      <Download className="size-3.5 shrink-0" aria-hidden />
                      {e.fileName}
                    </a>
                  ) : e.type === "link" && e.url ? (
                    <a
                      href={e.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium break-all underline"
                    >
                      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                      {e.url}
                    </a>
                  ) : (
                    <StickyNote className="mb-1 size-3.5 text-muted-foreground" aria-hidden />
                  )}
                  {e.text && <p className="whitespace-pre-line">{e.text}</p>}
                  {e.type === "file" && e.fileSize != null && (
                    <p className="mt-1 text-xs break-all text-muted-foreground">
                      {t("fileMeta", {
                        size: format.number(e.fileSize / 1024, { maximumFractionDigits: 0 }),
                      })}
                      {e.sha256 && <span className="block font-mono">SHA-256 {e.sha256}</span>}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">{fmt(e.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
          {writable && check.status !== "cancelled" && (
            <div className="mt-4 border-t pt-4">
              <CheckActionForm
                action={addEvidenceAction}
                submitLabel={t("addEvidence")}
                className="group/evidence flex flex-col gap-3"
                variant="outline"
                testId="add-evidence"
                resetOnSuccess
              >
                <input type="hidden" name="checkId" value={check.id} />
                <fieldset className="flex flex-wrap gap-4">
                  <legend className="sr-only">{t("evidenceType")}</legend>
                  <label className="flex items-center gap-1.5">
                    <input type="radio" name="type" value="text" defaultChecked />
                    {t("typeText")}
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="radio" name="type" value="link" />
                    {t("typeLink")}
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="radio" name="type" value="file" />
                    {t("typeFile")}
                  </label>
                </fieldset>
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  {t("evidenceText")}
                  <textarea
                    name="text"
                    rows={2}
                    maxLength={5000}
                    placeholder={t("evidenceTextPlaceholder")}
                    className="rounded-lg border p-2.5 font-normal"
                  />
                </label>
                <label className="hidden flex-col gap-1.5 text-sm font-medium group-has-[input[value=file]:checked]/evidence:flex">
                  {t("evidenceFile")}
                  <input
                    name="file"
                    type="file"
                    accept={ACCEPT}
                    className="text-sm font-normal file:mr-2 file:rounded-md file:border file:bg-muted file:px-2 file:py-1"
                  />
                  <span className="text-xs font-normal text-muted-foreground">{t("fileHint")}</span>
                </label>
                <label className="hidden flex-col gap-1.5 text-sm font-medium group-has-[input[value=link]:checked]/evidence:flex">
                  {t("evidenceUrl")}
                  <input
                    name="url"
                    type="url"
                    className="h-10 rounded-lg border px-3 font-normal"
                  />
                </label>
              </CheckActionForm>
            </div>
          )}
        </section>
        {writable && check.status === "planned" && (
          <section className="flex flex-col gap-3 rounded-2xl border bg-white p-4 sm:p-5">
            <div>
              <h2 className="text-lg font-semibold">{t("applyTitle")}</h2>
              <p className="text-sm text-muted-foreground">{t("applyHint")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <CheckActionForm
                action={setCheckStatusAction}
                submitLabel={t("markApplied")}
                size="lg"
                confirmMessage={t("markAppliedConfirm")}
                testId="mark-applied"
              >
                <input type="hidden" name="checkId" value={check.id} />
                <input type="hidden" name="to" value="applied" />
              </CheckActionForm>
              <CheckActionForm
                action={setCheckStatusAction}
                submitLabel={t("cancel")}
                size="lg"
                variant="outline"
                confirmMessage={t("cancelConfirm")}
              >
                <input type="hidden" name="checkId" value={check.id} />
                <input type="hidden" name="to" value="cancelled" />
              </CheckActionForm>
            </div>
          </section>
        )}
      </ResultView>

      <Disclosure
        className="mt-5"
        summary={<span className="font-medium">{t("audit")}</span>}
        bodyClassName="text-sm"
      >
        <p className="mb-3 text-muted-foreground">{t("frozen")}</p>
        <ol className="flex flex-col gap-2 border-l pl-4">
          {audit.map((a) => (
            <li key={String(a.id)}>
              <p>
                {t(`auditActions.${a.action.replace(".", "_")}` as "auditActions.check_create")}
              </p>
              <p className="text-xs text-muted-foreground">{fmt(a.createdAt)}</p>
            </li>
          ))}
        </ol>
      </Disclosure>
    </div>
  );
}
