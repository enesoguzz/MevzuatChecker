import { getTranslations } from "next-intl/server";
import type { RegulationArticle } from "@uyumkontrol/db";
import { saveArticleAction } from "@/app/[locale]/admin/actions";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "./action-form";
import { Field } from "./field";

export async function ArticleForm({
  regulationId,
  article,
}: {
  regulationId: string;
  article?: RegulationArticle;
}) {
  const t = await getTranslations("Admin");
  const a = article;
  return (
    <ActionForm
      action={saveArticleAction.bind(null, regulationId, a?.id ?? null)}
      submitLabel={a ? t("common.save") : t("common.create")}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t("articles.number")} htmlFor="number" hint={t("common.placeholderHint")}>
          <Input id="number" name="number" defaultValue={a?.number} required />
        </Field>
        <Field label={t("common.title")} htmlFor="title">
          <Input id="title" name="title" defaultValue={a?.title} required />
        </Field>
      </div>
      <Field label={t("articles.body")} htmlFor="body" hint={t("common.placeholderHint")}>
        <Textarea id="body" name="body" defaultValue={a?.body} rows={10} required />
      </Field>
      <Field label={t("articles.summary")} htmlFor="summary">
        <Textarea id="summary" name="summary" defaultValue={a?.summary ?? ""} />
      </Field>
      <Field label={t("regulations.sourceUrl")} htmlFor="sourceUrl">
        <Input id="sourceUrl" name="sourceUrl" defaultValue={a?.sourceUrl ?? ""} />
      </Field>
    </ActionForm>
  );
}
