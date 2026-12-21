import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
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
                <TableCell>{a.title}</TableCell>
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
