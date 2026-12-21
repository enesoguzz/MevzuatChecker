import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bulkArticlesAction } from "@/app/[locale]/admin/actions";
import { ActionForm } from "@/components/admin/action-form";
import { PageHeader, Section } from "@/components/admin/page-header";
import { RegulationForm } from "@/components/admin/regulation-form";
import { StatusBadge } from "@/components/admin/status-badge";
import { WorkflowActions } from "@/components/admin/workflow-actions";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function RegulationPage({
  params,
}: PageProps<"/[locale]/admin/mevzuat/[id]">) {
  const { id } = await params;
  const t = await getTranslations("Admin");
  const r = await getPrisma().regulation.findUnique({
    where: { id },
    include: { articles: { orderBy: [{ sortOrder: "asc" }, { number: "asc" }] } },
  });
  if (!r) notFound();
  const count = (s: string) => r.articles.filter((a) => a.status === s).length;
  const counts = {
    draft: count("draft"),
    reviewed: count("reviewed"),
    published: count("published"),
  };

  return (
    <>
      <PageHeader
        title={`${r.code} — ${r.name}`}
        back={{ href: "/admin/mevzuat", label: t("regulations.title") }}
      />
      <WorkflowActions
        entity="regulation"
        id={r.id}
        status={r.status}
        publishedAt={r.publishedAt}
        reviewedAt={r.reviewedAt}
        deleteRedirect="/admin/mevzuat"
      />
      <p className="my-4 text-xs text-muted-foreground">{t("workflow.editResetsReview")}</p>
      <RegulationForm regulation={r} />

      <Section title={t("regulations.bulkTitle")}>
        <p className="text-sm" data-testid="bulk-counts">
          {t("regulations.bulkCounts", counts)}
        </p>
        <div className="flex flex-wrap gap-3">
          {counts.draft > 0 && (
            <ActionForm
              action={bulkArticlesAction.bind(null, r.id, "reviewed")}
              submitLabel={t("regulations.bulkReview", { count: counts.draft })}
              variant="outline"
              className="flex items-center gap-2"
            />
          )}
          {counts.reviewed > 0 && (
            <ActionForm
              action={bulkArticlesAction.bind(null, r.id, "published")}
              submitLabel={t("regulations.bulkPublish", { count: counts.reviewed })}
              confirmMessage={t("regulations.bulkConfirm", { count: counts.reviewed })}
              className="flex items-center gap-2"
            />
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t("regulations.bulkHint")}</p>
      </Section>

      <Section title={t("regulations.articles")}>
        <div>
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/mevzuat/${r.id}/madde-ekle`}>{t("regulations.newArticle")}</Link>
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("articles.number")}</TableHead>
              <TableHead>{t("common.title")}</TableHead>
              <TableHead>{t("regulations.level")}</TableHead>
              <TableHead>{t("common.status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.articles.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <Link className="font-medium hover:underline" href={`/admin/maddeler/${a.id}`}>
                    {a.number}
                  </Link>
                </TableCell>
                <TableCell>
                  {a.title}
                  {a.repealed && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      ({t("regulations.repealed")})
                    </span>
                  )}
                </TableCell>
                <TableCell>{a.level ?? ""}</TableCell>
                <TableCell>
                  <StatusBadge status={a.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </>
  );
}
