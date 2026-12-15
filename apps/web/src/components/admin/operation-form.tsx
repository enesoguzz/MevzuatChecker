import { getPrisma, type Operation } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import { saveOperationAction } from "@/app/[locale]/admin/actions";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "./action-form";
import { Field } from "./field";

export async function OperationForm({ operation }: { operation?: Operation }) {
  const t = await getTranslations("Admin");
  const db = getPrisma();
  const [deviceTypes, vendors] = await Promise.all([
    db.deviceType.findMany({ orderBy: { name: "asc" } }),
    db.vendor.findMany({ orderBy: { name: "asc" } }),
  ]);
  const o = operation;
  return (
    <ActionForm
      action={saveOperationAction.bind(null, o?.id ?? null)}
      submitLabel={o ? t("common.save") : t("common.create")}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t("common.code")} htmlFor="code">
          <Input id="code" name="code" defaultValue={o?.code} required />
        </Field>
        <Field label={t("common.name")} htmlFor="name">
          <Input id="name" name="name" defaultValue={o?.name} required />
        </Field>
        <Field label={t("operations.deviceType")} htmlFor="deviceTypeId">
          <NativeSelect
            id="deviceTypeId"
            name="deviceTypeId"
            defaultValue={o?.deviceTypeId ?? ""}
            required
          >
            <option value="">{t("common.select")}</option>
            {deviceTypes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("operations.vendor")} htmlFor="vendorId">
          <NativeSelect id="vendorId" name="vendorId" defaultValue={o?.vendorId ?? ""}>
            <option value="">{t("operations.noVendor")}</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label={t("common.description")} htmlFor="description">
        <Textarea id="description" name="description" defaultValue={o?.description ?? ""} />
      </Field>
    </ActionForm>
  );
}
