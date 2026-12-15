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

export default async function RulesPage() {
  const t = await getTranslations("Admin");
  const tOutcome = await getTranslations("Outcome");
  // Her kural anahtarının son sürümü.
  const rows = await getPrisma().rule.findMany({
    distinct: ["ruleKey"],
    orderBy: [{ ruleKey: "asc" }, { version: "desc" }],
    include: { operation: true, control: true },
  });
  return (
    <>
      <PageHeader
        title={t("rules.title")}
        action={{ href: "/admin/kurallar/yeni", label: t("rules.new") }}
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("rules.ruleKey")}</TableHead>
            <TableHead>{t("rules.latest")}</TableHead>
            <TableHead>{t("rules.operation")}</TableHead>
            <TableHead>{t("rules.control")}</TableHead>
            <TableHead>{t("rules.outcome")}</TableHead>
            <TableHead>{t("common.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <Link className="font-medium hover:underline" href={`/admin/kurallar/${r.id}`}>
                  {r.ruleKey}
                </Link>
              </TableCell>
              <TableCell>v{r.version}</TableCell>
              <TableCell>{r.operation.code}</TableCell>
              <TableCell>{r.control.code}</TableCell>
              <TableCell>{tOutcome(r.outcome)}</TableCell>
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
