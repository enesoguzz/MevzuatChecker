import { EVIDENCE_FILE_TYPES, getCheck } from "@uyumkontrol/content";
import {
  ArrowLeft,
  CheckCheck,
  Download,
  ExternalLink,
  Paperclip,
  StickyNote,
  X,
} from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckActionForm } from "@/components/check/check-action-form";
import { CheckStatusChip } from "@/components/check/check-status";
import { ResultView, articleIds } from "@/components/check/result-view";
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
    <>
      <Link
        href="/kontroller"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      {sp.kaydedildi && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          {t("saved")}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">{t("title")}</p>
          <h1 className="text-2xl font-bold tracking-tight">
            {check.stored.operation.name}
            {check.reference && (
              <span className="ml-2 font-mono text-base font-normal text-muted-foreground">
                {check.reference}
              </span>
            )}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("by", { user: check.user.name, date: fmt(check.createdAt) })}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span data-testid="check-status">
            <CheckStatusChip status={check.status} label={tStatus(check.status)} />
          </span>
          {check.appliedAt && (
            <span className="text-xs text-muted-foreground">
              {t("appliedAt", { date: fmt(check.appliedAt) })}
            </span>
          )}
        </div>
      </div>

      {writable && check.status === "planned" && (
        <div className="mb-6 flex flex-wrap gap-2">
          <CheckActionForm
            action={setCheckStatusAction}
            submitLabel={
              <>
                <CheckCheck aria-hidden />
                {t("markApplied")}
              </>
            }
            confirmMessage={t("markAppliedConfirm")}
            testId="mark-applied"
          >
            <input type="hidden" name="checkId" value={check.id} />
            <input type="hidden" name="to" value="applied" />
          </CheckActionForm>
          <CheckActionForm
            action={setCheckStatusAction}
            submitLabel={
              <>
                <X aria-hidden />
                {t("cancel")}
              </>
            }
            variant="outline"
            confirmMessage={t("cancelConfirm")}
          >
            <input type="hidden" name="checkId" value={check.id} />
            <input type="hidden" name="to" value="cancelled" />
          </CheckActionForm>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <p className="mb-3 text-xs text-muted-foreground">{t("frozen")}</p>
          <ResultView stored={check.stored} details={details} demo={isDemoContent()} compact />
        </div>

        <aside className="flex flex-col gap-4">
          <section className="rounded-xl border bg-white p-4" data-testid="evidence">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <Paperclip className="size-4" aria-hidden />
              {t("evidence")}
            </h2>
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
                <p className="mb-2 text-sm font-medium">{t("addEvidence")}</p>
                <CheckActionForm
                  action={addEvidenceAction}
                  submitLabel={t("addEvidence")}
                  size="sm"
                  testId="add-evidence"
                  resetOnSuccess
                >
                  <input type="hidden" name="checkId" value={check.id} />
                  <fieldset className="flex gap-3 text-sm">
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
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    {t("evidenceText")}
                    <textarea
                      name="text"
                      rows={3}
                      maxLength={5000}
                      placeholder={t("evidenceTextPlaceholder")}
                      className="rounded-md border p-2 text-sm font-normal"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    {t("evidenceFile")}
                    <input
                      name="file"
                      type="file"
                      accept={ACCEPT}
                      className="text-sm font-normal file:mr-2 file:rounded-md file:border file:bg-muted file:px-2 file:py-1"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium">
                    {t("evidenceUrl")}
                    <input
                      name="url"
                      type="url"
                      className="h-9 rounded-md border px-2 text-sm font-normal"
                    />
                  </label>
                </CheckActionForm>
                <p className="mt-2 text-xs text-muted-foreground">{t("fileHint")}</p>
              </div>
            )}
          </section>

          <section className="rounded-xl border bg-white p-4 text-sm">
            <h2 className="mb-3 font-semibold">{t("audit")}</h2>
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
          </section>
        </aside>
      </div>
    </>
  );
}
