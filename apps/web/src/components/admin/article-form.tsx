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
        <Field label={t("articles.sortOrder")} htmlFor="sortOrder">
          <Input id="sortOrder" name="sortOrder" type="number" defaultValue={a?.sortOrder ?? 0} />
        </Field>
        <Field label={t("articles.level")} htmlFor="level" hint={t("articles.levelHint")}>
          <Input id="level" name="level" type="number" min={1} defaultValue={a?.level ?? ""} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="repealed" defaultChecked={a?.repealed ?? false} />
        {t("articles.repealed")}
      </label>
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
