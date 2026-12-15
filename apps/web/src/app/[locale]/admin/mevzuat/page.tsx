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

export default async function RegulationsPage() {
  const t = await getTranslations("Admin");
  const rows = await getPrisma().regulation.findMany({
    orderBy: { code: "asc" },
    include: { _count: { select: { articles: true } } },
  });
  return (
    <>
      <PageHeader
        title={t("regulations.title")}
        action={{ href: "/admin/mevzuat/yeni", label: t("regulations.new") }}
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("common.code")}</TableHead>
            <TableHead>{t("common.name")}</TableHead>
            <TableHead>{t("regulations.issuer")}</TableHead>
            <TableHead>{t("regulations.articles")}</TableHead>
            <TableHead>{t("common.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <Link
                  className="font-medium underline-offset-4 hover:underline"
                  href={`/admin/mevzuat/${r.id}`}
                >
                  {r.code}
                </Link>
              </TableCell>
              <TableCell>{r.name}</TableCell>
              <TableCell>{r.issuer}</TableCell>
              <TableCell>{r._count.articles}</TableCell>
              <TableCell>
                <StatusBadge status={r.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
