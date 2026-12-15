import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { newRuleVersionAction } from "@/app/[locale]/admin/actions";
import { ActionForm } from "@/components/admin/action-form";
import { PageHeader, Section } from "@/components/admin/page-header";
import { RuleForm } from "@/components/admin/rule-form";
import { StatusBadge } from "@/components/admin/status-badge";
import { WorkflowActions } from "@/components/admin/workflow-actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function RulePage({ params }: PageProps<"/[locale]/admin/kurallar/[id]">) {
  const { id } = await params;
  const t = await getTranslations("Admin");
  const db = getPrisma();
  const r = await db.rule.findUnique({ where: { id } });
  if (!r) notFound();
  const versions = await db.rule.findMany({
    where: { ruleKey: r.ruleKey },
    orderBy: { version: "desc" },
  });
  const immutable = r.status === "published" || r.status === "archived";
  const hasOpen = versions.some((v) => v.status === "draft" || v.status === "reviewed");

  return (
    <>
      <PageHeader
        title={`${r.ruleKey} · v${r.version}`}
        back={{ href: "/admin/kurallar", label: t("rules.title") }}
      />
      <WorkflowActions
        entity="rule"
        id={r.id}
        status={r.status}
        publishedAt={r.publishedAt}
        reviewedAt={r.reviewedAt}
        deleteRedirect="/admin/kurallar"
      />
      {immutable && (
        <div className="my-4 flex flex-wrap items-center gap-3 rounded-md border bg-muted/40 p-3 text-sm">
          <span>{t("rules.immutable")}</span>
          {!hasOpen && (
            <ActionForm
              action={newRuleVersionAction.bind(null, r.ruleKey)}
              submitLabel={t("rules.newVersion")}
              variant="secondary"
              className="flex items-center gap-2"
            />
          )}
        </div>
      )}
      {!immutable && (
        <p className="my-4 text-xs text-muted-foreground">{t("workflow.editResetsReview")}</p>
      )}
      <RuleForm rule={r} readOnly={immutable} />

      <Section title={t("rules.versions")}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("rules.version")}</TableHead>
              <TableHead>{t("common.status")}</TableHead>
              <TableHead>{t("common.updatedAt")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {versions.map((v) => (
              <TableRow key={v.id} className={v.id === r.id ? "bg-muted/50" : undefined}>
                <TableCell>
                  <Link className="hover:underline" href={`/admin/kurallar/${v.id}`}>
                    v{v.version}
                  </Link>
                </TableCell>
                <TableCell>
                  <StatusBadge status={v.status} />
                </TableCell>
                <TableCell>
                  {v.updatedAt.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </>
  );
}
