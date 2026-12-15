import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { RegulationForm } from "@/components/admin/regulation-form";

export default async function NewRegulationPage() {
  const t = await getTranslations("Admin");
  return (
    <>
      <PageHeader
        title={t("regulations.new")}
        back={{ href: "/admin/mevzuat", label: t("regulations.title") }}
      />
      <RegulationForm />
    </>
  );
}
