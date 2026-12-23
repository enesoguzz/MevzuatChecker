import { getTranslations } from "next-intl/server";
import type { Regulation } from "@uyumkontrol/db";
import { REGULATION_KINDS } from "@uyumkontrol/shared";
import { saveRegulationAction } from "@/app/[locale]/admin/actions";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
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
        <Field label={t("regulations.kind")} htmlFor="kind">
          <NativeSelect id="kind" name="kind" defaultValue={r?.kind ?? "other"}>
            {REGULATION_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`regulations.kinds.${k}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("regulations.issuer")} htmlFor="issuer" hint={t("common.placeholderHint")}>
          <Input id="issuer" name="issuer" defaultValue={r?.issuer} required />
        </Field>
        <Field label={t("regulations.version")} htmlFor="version">
          <Input id="version" name="version" defaultValue={r?.version ?? ""} />
        </Field>
        <Field label={t("regulations.gazetteDate")} htmlFor="gazetteDate">
          <Input
            id="gazetteDate"
            name="gazetteDate"
            type="date"
            defaultValue={r?.gazetteDate?.toISOString().slice(0, 10) ?? ""}
          />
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
      <Field label={t("regulations.notes")} htmlFor="notes">
        <Textarea id="notes" name="notes" defaultValue={r?.notes ?? ""} />
      </Field>
      <Field label={t("regulations.sourceSha256")} htmlFor="sourceSha256">
        <Input
          id="sourceSha256"
          name="sourceSha256"
          defaultValue={r?.sourceSha256 ?? ""}
          className="font-mono text-xs"
        />
      </Field>
    </ActionForm>
  );
}
