import { getTranslations } from "next-intl/server";
import { ControlForm } from "@/components/admin/control-form";
import { PageHeader } from "@/components/admin/page-header";

export default async function NewControlPage() {
  const t = await getTranslations("Admin");
  return (
    <>
      <PageHeader
        title={t("controls.new")}
        back={{ href: "/admin/kontroller", label: t("controls.title") }}
      />
      <ControlForm />
    </>
  );
}
