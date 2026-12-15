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

export default async function DeviceTypesPage() {
  const t = await getTranslations("Admin");
  const rows = await getPrisma().deviceType.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { operations: true } } },
  });
  return (
    <>
      <PageHeader
        title={t("deviceTypes.title")}
        action={{ href: "/admin/cihaz-tipleri/yeni", label: t("deviceTypes.new") }}
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("common.code")}</TableHead>
            <TableHead>{t("common.name")}</TableHead>
            <TableHead>{t("nav.operations")}</TableHead>
            <TableHead>{t("common.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((d) => (
            <TableRow key={d.id}>
              <TableCell>
                <Link className="font-medium hover:underline" href={`/admin/cihaz-tipleri/${d.id}`}>
                  {d.code}
                </Link>
              </TableCell>
              <TableCell>{d.name}</TableCell>
              <TableCell>{d._count.operations}</TableCell>
              <TableCell>
                <StatusBadge status={d.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
