import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function summarize(before: unknown, after: unknown): string {
  if (before && after && typeof before === "object" && typeof after === "object") {
    const b = before as Record<string, unknown>;
    const a = after as Record<string, unknown>;
    const skip = new Set(["updatedAt", "createdAt"]);
    const keys = Object.keys(a).filter(
      (k) => !skip.has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]),
    );
    return keys.map((k) => `${k}: ${JSON.stringify(b[k])} → ${JSON.stringify(a[k])}`).join("; ");
  }
  return "";
}

export default async function HistoryPage() {
  const t = await getTranslations("Admin");
  const db = getPrisma();
  const logs = await db.auditLog.findMany({
    where: { orgId: null },
    orderBy: { id: "desc" },
    take: 200,
  });
  const userIds = [...new Set(logs.map((l) => l.actorUserId).filter((x): x is string => !!x))];
  const users = new Map(
    (await db.user.findMany({ where: { id: { in: userIds } } })).map((u) => [u.id, u.email]),
  );

  return (
    <>
      <PageHeader title={t("history.title")} />
      <p className="mb-4 text-sm text-muted-foreground">{t("history.intro")}</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("history.when")}</TableHead>
            <TableHead>{t("history.who")}</TableHead>
            <TableHead>{t("history.action")}</TableHead>
            <TableHead>{t("history.entity")}</TableHead>
            <TableHead>{t("history.change")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.map((l) => (
            <TableRow key={l.id.toString()}>
              <TableCell className="whitespace-nowrap text-xs">
                {l.createdAt.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}
              </TableCell>
              <TableCell className="text-xs">
                {(l.actorUserId && users.get(l.actorUserId)) ?? "—"}
              </TableCell>
              <TableCell className="text-xs">
                {t.has(`history.actions.${l.action.replace(".", "_")}`)
                  ? t(
                      `history.actions.${l.action.replace(".", "_")}` as "history.actions.content_create",
                    )
                  : l.action}
              </TableCell>
              <TableCell className="text-xs">
                {t.has(`entities.${l.entityType}`)
                  ? t(`entities.${l.entityType}` as "entities.rule")
                  : l.entityType}{" "}
                <code className="text-muted-foreground">{l.entityId.slice(0, 10)}</code>
              </TableCell>
              <TableCell className="max-w-md truncate text-xs" title={summarize(l.before, l.after)}>
                {summarize(l.before, l.after)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
