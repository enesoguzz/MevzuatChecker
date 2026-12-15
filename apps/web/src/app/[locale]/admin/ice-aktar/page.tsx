import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ImportForm } from "./import-form";

export default async function ImportPage() {
  const t = await getTranslations("Admin");
  return (
    <>
      <PageHeader title={t("import.title")} />
      <p className="mb-6 max-w-3xl text-sm text-muted-foreground">{t("import.intro")}</p>
      <ImportForm />
    </>
  );
}
