import { getTranslations } from "next-intl/server";
import { DeviceTypeForm } from "@/components/admin/device-type-form";
import { PageHeader } from "@/components/admin/page-header";

export default async function NewDeviceTypePage() {
  const t = await getTranslations("Admin");
  return (
    <>
      <PageHeader
        title={t("deviceTypes.new")}
        back={{ href: "/admin/cihaz-tipleri", label: t("deviceTypes.title") }}
      />
      <DeviceTypeForm />
    </>
  );
}
