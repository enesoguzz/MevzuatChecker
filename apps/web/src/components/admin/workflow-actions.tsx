import { getTranslations } from "next-intl/server";
import type { ContentEntity } from "@uyumkontrol/content";
import { STATUS_TRANSITIONS, type ContentStatus } from "@uyumkontrol/shared";
import { deleteDraftAction, transitionAction } from "@/app/[locale]/admin/actions";
import { ActionForm } from "./action-form";
import { StatusBadge } from "./status-badge";

const LABEL: Record<ContentStatus, "toDraft" | "toReviewed" | "toPublished" | "toArchived"> = {
  draft: "toDraft",
  reviewed: "toReviewed",
  published: "toPublished",
  archived: "toArchived",
};

/** Durum rozeti + izin verilen geçiş butonları + (hiç yayımlanmamış taslak için) silme. */
export async function WorkflowActions({
  entity,
  id,
  status,
  publishedAt,
  reviewedAt,
  deleteRedirect,
}: {
  entity: ContentEntity;
  id: string;
  status: ContentStatus;
  publishedAt: Date | null;
  reviewedAt: Date | null;
  deleteRedirect?: string;
}) {
  const t = await getTranslations("Admin");
  const fmt = (d: Date) => d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
  const transitions = STATUS_TRANSITIONS[status].filter(
    (to) => !(entity === "rule" && status === "archived" && to === "draft"),
  );

  return (
    <div className="flex flex-col gap-2" data-testid="workflow">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={status} />
        {transitions.map((to) => (
          <ActionForm
            key={to}
            action={transitionAction.bind(null, entity, id, to)}
            submitLabel={t(`workflow.${LABEL[to]}`)}
            variant={to === "published" ? "default" : "outline"}
            className="flex items-center gap-2"
          />
        ))}
        {deleteRedirect && status === "draft" && !publishedAt && (
          <ActionForm
            action={deleteDraftAction.bind(null, entity, id, deleteRedirect)}
            submitLabel={t("common.delete")}
            variant="destructive"
            className="flex items-center gap-2"
            confirmMessage={t("common.confirmDelete")}
          />
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {reviewedAt && status !== "draft" && (
          <span>{t("workflow.reviewedAt", { when: fmt(reviewedAt) })}</span>
        )}
        {reviewedAt && status !== "draft" && publishedAt && <span> · </span>}
        {publishedAt && <span>{t("workflow.publishedAt", { when: fmt(publishedAt) })}</span>}
      </p>
    </div>
  );
}
