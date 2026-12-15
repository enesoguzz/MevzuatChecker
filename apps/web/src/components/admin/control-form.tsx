import { getTranslations } from "next-intl/server";
import type { Control } from "@uyumkontrol/db";
import { saveControlAction } from "@/app/[locale]/admin/actions";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "./action-form";
import { Field } from "./field";

export async function ControlForm({ control }: { control?: Control }) {
  const t = await getTranslations("Admin");
  const c = control;
  return (
    <ActionForm
      action={saveControlAction.bind(null, c?.id ?? null)}
      submitLabel={c ? t("common.save") : t("common.create")}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t("common.code")} htmlFor="code">
          <Input id="code" name="code" defaultValue={c?.code} required />
        </Field>
        <Field label={t("controls.category")} htmlFor="category">
          <Input id="category" name="category" defaultValue={c?.category} required />
        </Field>
      </div>
      <Field label={t("common.title")} htmlFor="title">
        <Input id="title" name="title" defaultValue={c?.title} required />
      </Field>
      <Field label={t("common.description")} htmlFor="description">
        <Textarea id="description" name="description" defaultValue={c?.description} required />
      </Field>
    </ActionForm>
  );
}
