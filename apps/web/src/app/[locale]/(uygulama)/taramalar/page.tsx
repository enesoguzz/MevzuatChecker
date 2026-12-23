import { listScans } from "@uyumkontrol/content";
import { FileSearch } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OutcomeChip } from "@/components/check/outcome";
import { Button } from "@/components/ui/button";
import { canWriteChecks, getMemberContext } from "@/server/org";

export const dynamic = "force-dynamic";

export default async function ScansPage() {
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const t = await getTranslations("Scan");
  const tOutcome = await getTranslations("Outcome");
  const format = await getFormatter();
  const { total, rows } = await listScans(ctx.db);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("list.title")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("list.subtitle", { org: ctx.org.name })}
          </p>
        </div>
        {canWriteChecks(ctx.role) && (
          <Button asChild>
            <Link href="/taramalar/yeni">
              <FileSearch aria-hidden />
              {t("list.new")}
            </Link>
          </Button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border bg-white p-6 text-sm text-muted-foreground">
          {t("list.empty")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-sm" data-testid="scan-table">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                {(["date", "device", "file", "reference", "result", "user"] as const).map((c) => (
                  <th key={c} className="px-4 py-2 font-medium">
                    {t(`list.cols.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-muted/30" data-testid="scan-row">
                  <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                    {format.dateTime(r.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td className="px-4 py-3">
                    <Link href={`/taramalar/${r.id}`} className="font-medium hover:underline">
                      {r.hostname ?? t("unnamed")}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {t(`vendor.${r.vendor}` as "vendor.fortios")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs break-all">{r.fileName}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.reference ?? "—"}</td>
                  <td className="px-4 py-3">
                    {r.overallStatus ? (
                      <OutcomeChip value={r.overallStatus} label={tOutcome(r.overallStatus)} />
                    ) : (
                      <span className="text-xs font-medium">{t("list.pending")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">{r.user.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > rows.length && (
        <p className="mt-3 text-xs text-muted-foreground">
          {t("list.truncated", { shown: rows.length, total })}
        </p>
      )}
    </>
  );
}
