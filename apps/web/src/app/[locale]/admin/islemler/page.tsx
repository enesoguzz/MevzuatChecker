import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function OperationsPage() {
  const t = await getTranslations("Admin");
  const rows = await getPrisma().operation.findMany({
    orderBy: [{ deviceType: { name: "asc" } }, { name: "asc" }],
    include: {
      deviceType: true,
      vendor: true,
      _count: { select: { parameters: true, rules: true } },
    },
  });
  return (
    <>
      <PageHeader
        title={t("operations.title")}
        action={{ href: "/admin/islemler/yeni", label: t("operations.new") }}
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("common.code")}</TableHead>
            <TableHead>{t("common.name")}</TableHead>
            <TableHead>{t("operations.deviceType")}</TableHead>
            <TableHead>{t("operations.vendor")}</TableHead>
            <TableHead>{t("operations.parameters")}</TableHead>
            <TableHead>{t("nav.rules")}</TableHead>
            <TableHead>{t("common.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((o) => (
            <TableRow key={o.id}>
              <TableCell>
                <Link className="font-medium hover:underline" href={`/admin/islemler/${o.id}`}>
                  {o.code}
                </Link>
              </TableCell>
              <TableCell>{o.name}</TableCell>
              <TableCell>{o.deviceType.name}</TableCell>
              <TableCell>{o.vendor?.name ?? "—"}</TableCell>
              <TableCell>{o._count.parameters}</TableCell>
              <TableCell>{o._count.rules}</TableCell>
              <TableCell>
                <StatusBadge status={o.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
