import { getTranslations } from "next-intl/server";
import type { DeviceType } from "@uyumkontrol/db";
import { saveDeviceTypeAction } from "@/app/[locale]/admin/actions";
import { Input } from "@/components/ui/input";
import { ActionForm } from "./action-form";
import { Field } from "./field";

export async function DeviceTypeForm({ deviceType }: { deviceType?: DeviceType }) {
  const t = await getTranslations("Admin");
  const d = deviceType;
  return (
    <ActionForm
      action={saveDeviceTypeAction.bind(null, d?.id ?? null)}
      submitLabel={d ? t("common.save") : t("common.create")}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t("common.code")} htmlFor="code">
          <Input id="code" name="code" defaultValue={d?.code} required />
        </Field>
        <Field label={t("common.name")} htmlFor="name">
          <Input id="name" name="name" defaultValue={d?.name} required />
        </Field>
      </div>
    </ActionForm>
  );
}
