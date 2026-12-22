import { listOrganizations } from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function OrgsPage() {
  const t = await getTranslations("Admin");
  const orgs = await listOrganizations(getPrisma());
  return (
    <>
      <PageHeader
        title={t("orgs.title")}
        action={{ href: "/admin/kurumlar/yeni", label: t("orgs.new") }}
      />
      <p className="mb-4 max-w-3xl text-sm text-muted-foreground">{t("orgs.intro")}</p>
      {orgs.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("orgs.empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("orgs.name")}</TableHead>
              <TableHead>{t("orgs.sector")}</TableHead>
              <TableHead>{t("orgs.regulations")}</TableHead>
              <TableHead>{t("orgs.members")}</TableHead>
              <TableHead>{t("orgs.checks")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orgs.map((o) => (
              <TableRow key={o.id}>
                <TableCell>
                  <Link className="font-medium hover:underline" href={`/admin/kurumlar/${o.id}`}>
                    {o.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{o.slug}</span>
                </TableCell>
                <TableCell>{o.profile?.sector ?? "—"}</TableCell>
                <TableCell className="text-xs">
                  {o.profile?.regulations.join(", ") || "—"}
                </TableCell>
                <TableCell>{o._count.memberships}</TableCell>
                <TableCell>{o._count.checks}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
