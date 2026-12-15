import { getTranslations } from "next-intl/server";
import type { Regulation } from "@uyumkontrol/db";
import { saveRegulationAction } from "@/app/[locale]/admin/actions";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "./action-form";
import { Field } from "./field";

export async function RegulationForm({ regulation }: { regulation?: Regulation }) {
  const t = await getTranslations("Admin");
  const r = regulation;
  return (
    <ActionForm
      action={saveRegulationAction.bind(null, r?.id ?? null)}
      submitLabel={r ? t("common.save") : t("common.create")}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t("common.code")} htmlFor="code">
          <Input id="code" name="code" defaultValue={r?.code} required />
        </Field>
        <Field label={t("common.name")} htmlFor="name">
          <Input id="name" name="name" defaultValue={r?.name} required />
        </Field>
        <Field label={t("regulations.issuer")} htmlFor="issuer" hint={t("common.placeholderHint")}>
          <Input id="issuer" name="issuer" defaultValue={r?.issuer} required />
        </Field>
        <Field label={t("regulations.version")} htmlFor="version">
          <Input id="version" name="version" defaultValue={r?.version ?? ""} />
        </Field>
        <Field label={t("regulations.effectiveDate")} htmlFor="effectiveDate">
          <Input
            id="effectiveDate"
            name="effectiveDate"
            type="date"
            defaultValue={r?.effectiveDate?.toISOString().slice(0, 10) ?? ""}
          />
        </Field>
        <Field label={t("regulations.sourceUrl")} htmlFor="sourceUrl">
          <Input id="sourceUrl" name="sourceUrl" defaultValue={r?.sourceUrl ?? ""} />
        </Field>
        <Field label={t("regulations.license")} htmlFor="license">
          <Input id="license" name="license" defaultValue={r?.license ?? ""} />
        </Field>
      </div>
      <Field label={t("regulations.attribution")} htmlFor="attribution">
        <Textarea id="attribution" name="attribution" defaultValue={r?.attribution ?? ""} />
      </Field>
    </ActionForm>
  );
}
