import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArticleForm } from "@/components/admin/article-form";
import { PageHeader } from "@/components/admin/page-header";

export default async function NewArticlePage({
  params,
}: PageProps<"/[locale]/admin/mevzuat/[id]/madde-ekle">) {
  const { id } = await params;
  const t = await getTranslations("Admin");
  const r = await getPrisma().regulation.findUnique({ where: { id } });
  if (!r) notFound();
  return (
    <>
      <PageHeader
        title={t("regulations.newArticle")}
        back={{ href: `/admin/mevzuat/${r.id}`, label: r.code }}
      />
      <ArticleForm regulationId={r.id} />
    </>
  );
}
