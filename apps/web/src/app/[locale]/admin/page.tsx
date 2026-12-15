import { getPrisma } from "@uyumkontrol/db";
import { CONTENT_STATUSES } from "@uyumkontrol/shared";
import { getTranslations } from "next-intl/server";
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

export default async function AdminDashboard() {
  const t = await getTranslations("Admin");
  const db = getPrisma();
  const by = { by: ["status"] as ["status"], _count: true as const };
  const rows = [
    ["regulation", await db.regulation.groupBy(by)],
    ["article", await db.regulationArticle.groupBy(by)],
    ["control", await db.control.groupBy(by)],
    ["deviceType", await db.deviceType.groupBy(by)],
    ["operation", await db.operation.groupBy(by)],
    ["rule", await db.rule.groupBy(by)],
  ] as const;

  return (
    <>
      <PageHeader title={t("nav.dashboard")} />
      <p className="mb-4 text-sm text-muted-foreground">{t("dashboard.intro")}</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("dashboard.entity")}</TableHead>
            {CONTENT_STATUSES.map((s) => (
              <TableHead key={s}>
                <StatusBadge status={s} />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([entity, groups]) => (
            <TableRow key={entity}>
              <TableCell className="font-medium">{t(`entities.${entity}`)}</TableCell>
              {CONTENT_STATUSES.map((s) => (
                <TableCell key={s}>{groups.find((g) => g.status === s)?._count ?? 0}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
