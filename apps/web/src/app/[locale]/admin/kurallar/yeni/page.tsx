import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { RuleForm } from "@/components/admin/rule-form";

export default async function NewRulePage({
  searchParams,
}: PageProps<"/[locale]/admin/kurallar/yeni">) {
  const t = await getTranslations("Admin");
  const { operationId } = await searchParams;
  return (
    <>
      <PageHeader
        title={t("rules.new")}
        back={{ href: "/admin/kurallar", label: t("rules.title") }}
      />
      <RuleForm defaultOperationId={typeof operationId === "string" ? operationId : undefined} />
    </>
  );
}
