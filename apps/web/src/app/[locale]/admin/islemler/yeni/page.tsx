import { getTranslations } from "next-intl/server";
import { OperationForm } from "@/components/admin/operation-form";
import { PageHeader } from "@/components/admin/page-header";

export default async function NewOperationPage() {
  const t = await getTranslations("Admin");
  return (
    <>
      <PageHeader
        title={t("operations.new")}
        back={{ href: "/admin/islemler", label: t("operations.title") }}
      />
      <OperationForm />
    </>
  );
}
