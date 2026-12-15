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

export default async function ControlsPage() {
  const t = await getTranslations("Admin");
  const rows = await getPrisma().control.findMany({
    orderBy: { code: "asc" },
    include: { _count: { select: { articles: true, rules: true } } },
  });
  return (
    <>
      <PageHeader
        title={t("controls.title")}
        action={{ href: "/admin/kontroller/yeni", label: t("controls.new") }}
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("common.code")}</TableHead>
            <TableHead>{t("common.title")}</TableHead>
            <TableHead>{t("controls.category")}</TableHead>
            <TableHead>{t("controls.mappedArticles")}</TableHead>
            <TableHead>{t("nav.rules")}</TableHead>
            <TableHead>{t("common.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((c) => (
            <TableRow key={c.id}>
              <TableCell>
                <Link className="font-medium hover:underline" href={`/admin/kontroller/${c.id}`}>
                  {c.code}
                </Link>
              </TableCell>
              <TableCell>{c.title}</TableCell>
              <TableCell>{c.category}</TableCell>
              <TableCell>{c._count.articles}</TableCell>
              <TableCell>{c._count.rules}</TableCell>
              <TableCell>
                <StatusBadge status={c.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
