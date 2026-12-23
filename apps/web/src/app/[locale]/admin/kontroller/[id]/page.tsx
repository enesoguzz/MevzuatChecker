import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { saveControlArticlesAction } from "@/app/[locale]/admin/actions";
import { ActionForm } from "@/components/admin/action-form";
import { ControlForm } from "@/components/admin/control-form";
import { PageHeader, Section } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { WorkflowActions } from "@/components/admin/workflow-actions";

export default async function ControlPage({
  params,
}: PageProps<"/[locale]/admin/kontroller/[id]">) {
  const { id } = await params;
  const t = await getTranslations("Admin");
  const db = getPrisma();
  const c = await db.control.findUnique({
    where: { id },
    include: { articles: { select: { articleId: true } } },
  });
  if (!c) notFound();
  const regulations = await db.regulation.findMany({
    orderBy: { code: "asc" },
    include: {
      articles: {
        orderBy: [{ sortOrder: "asc" }, { number: "asc" }],
        where: { status: { not: "archived" } },
      },
    },
  });
  const mapped = new Set(c.articles.map((a) => a.articleId));

  return (
    <>
      <PageHeader
        title={`${c.code} — ${c.title}`}
        back={{ href: "/admin/kontroller", label: t("controls.title") }}
      />
      <WorkflowActions
        entity="control"
        id={c.id}
        status={c.status}
        publishedAt={c.publishedAt}
        reviewedAt={c.reviewedAt}
        deleteRedirect="/admin/kontroller"
      />
      <p className="my-4 text-xs text-muted-foreground">{t("workflow.editResetsReview")}</p>
      <ControlForm control={c} />

      <Section title={t("controls.mappedArticles")}>
        <p className="text-sm text-muted-foreground">{t("controls.mappingHelp")}</p>
        {mapped.size > 0 && (
          <ul className="list-disc pl-5 text-sm" data-testid="mapped-summary">
            {regulations.flatMap((r) =>
              r.articles
                .filter((a) => mapped.has(a.id))
                .map((a) => (
                  <li key={a.id}>
                    {r.code} {a.number} — {a.title}
                  </li>
                )),
            )}
          </ul>
        )}
        <ActionForm
          action={saveControlArticlesAction.bind(null, c.id)}
          submitLabel={t("controls.saveMapping")}
        >
          <div className="flex flex-col gap-4">
            {regulations.map((r) => {
              const selected = r.articles.filter((a) => mapped.has(a.id));
              return (
                <details
                  key={r.id}
                  open={selected.length > 0}
                  className="rounded-md border p-3"
                  data-testid={`mapping-${r.code}`}
                >
                  <summary className="cursor-pointer text-sm font-medium">
                    {r.code} — {r.name}{" "}
                    <span className="font-normal text-muted-foreground">
                      {t("controls.selectedCount", {
                        selected: selected.length,
                        total: r.articles.length,
                      })}
                    </span>
                  </summary>
                  <div className="mt-2 flex flex-col gap-1">
                    {r.articles.map((a) => (
                      <label key={a.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          name="articleIds"
                          value={a.id}
                          defaultChecked={mapped.has(a.id)}
                        />
                        <span>
                          {a.number} — {a.title}
                        </span>
                        <StatusBadge status={a.status} />
                      </label>
                    ))}
                    {r.articles.length === 0 && (
                      <span className="text-xs text-muted-foreground">{t("common.none")}</span>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </ActionForm>
      </Section>
    </>
  );
}
