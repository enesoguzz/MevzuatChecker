import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DeviceTypeForm } from "@/components/admin/device-type-form";
import { PageHeader } from "@/components/admin/page-header";
import { WorkflowActions } from "@/components/admin/workflow-actions";

export default async function DeviceTypePage({
  params,
}: PageProps<"/[locale]/admin/cihaz-tipleri/[id]">) {
  const { id } = await params;
  const t = await getTranslations("Admin");
  const d = await getPrisma().deviceType.findUnique({ where: { id } });
  if (!d) notFound();
  return (
    <>
      <PageHeader
        title={d.name}
        back={{ href: "/admin/cihaz-tipleri", label: t("deviceTypes.title") }}
      />
      <WorkflowActions
        entity="deviceType"
        id={d.id}
        status={d.status}
        publishedAt={d.publishedAt}
        reviewedAt={d.reviewedAt}
        deleteRedirect="/admin/cihaz-tipleri"
      />
      <p className="my-4 text-xs text-muted-foreground">{t("workflow.editResetsReview")}</p>
      <DeviceTypeForm deviceType={d} />
    </>
  );
}
