import { getTranslations } from "next-intl/server";
import { OrgForm } from "@/components/admin/org-form";
import { PageHeader } from "@/components/admin/page-header";

export default async function NewOrgPage() {
  const t = await getTranslations("Admin");
  return (
    <>
      <PageHeader
        title={t("orgs.new")}
        back={{ href: "/admin/kurumlar", label: t("orgs.title") }}
      />
      <OrgForm />
    </>
  );
}
