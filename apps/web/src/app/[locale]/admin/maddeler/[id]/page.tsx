import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleForm } from "@/components/admin/article-form";
import { PageHeader, Section } from "@/components/admin/page-header";
import { WorkflowActions } from "@/components/admin/workflow-actions";

export default async function ArticlePage({ params }: PageProps<"/[locale]/admin/maddeler/[id]">) {
  const { id } = await params;
  const t = await getTranslations("Admin");
  const a = await getPrisma().regulationArticle.findUnique({
    where: { id },
    include: { regulation: true, controls: { include: { control: true } } },
  });
  if (!a) notFound();
  return (
    <>
      <PageHeader
        title={`${a.regulation.code} ${a.number}`}
        back={{ href: `/admin/mevzuat/${a.regulationId}`, label: a.regulation.code }}
      />
      <WorkflowActions
        entity="article"
        id={a.id}
        status={a.status}
        publishedAt={a.publishedAt}
        reviewedAt={a.reviewedAt}
        deleteRedirect={`/admin/mevzuat/${a.regulationId}`}
      />
      <p className="my-4 text-xs text-muted-foreground">{t("workflow.editResetsReview")}</p>
      <ArticleForm regulationId={a.regulationId} article={a} />
      <Section title={t("nav.controls")}>
        <ul className="list-disc pl-5 text-sm">
          {a.controls.map(({ control }) => (
            <li key={control.id}>
              <Link className="hover:underline" href={`/admin/kontroller/${control.id}`}>
                {control.code} — {control.title}
              </Link>
            </li>
          ))}
          {a.controls.length === 0 && <li className="list-none">{t("common.none")}</li>}
        </ul>
      </Section>
    </>
  );
}
