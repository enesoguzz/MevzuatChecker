import { listChecks, type CheckListFilter } from "@uyumkontrol/content";
import type { CheckStatus, OverallStatus } from "@uyumkontrol/db";
import { Plus } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckStatusChip } from "@/components/check/check-status";
import { OutcomeChip } from "@/components/check/outcome";
import { Button } from "@/components/ui/button";
import { getMemberContext } from "@/server/org";
import { getWizardCatalog } from "@/server/wizard";

export const dynamic = "force-dynamic";

const STATUSES: CheckStatus[] = ["planned", "applied", "cancelled"];
const OVERALL: OverallStatus[] = [
  "non_compliant",
  "risky",
  "conditional",
  "compliant",
  "not_evaluated",
];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
function day(s: string, plusOne = false): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const d = new Date(`${s}T00:00:00+03:00`);
  if (Number.isNaN(d.getTime())) return undefined;
  if (plusOne) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const sp = await searchParams;
  const t = await getTranslations("Check.history");
  const tStatus = await getTranslations("Check.status");
  const tOutcome = await getTranslations("Outcome");
  const format = await getFormatter();
  const f = {
    q: one(sp.q),
    status: one(sp.status),
    overall: one(sp.overall),
    device: one(sp.device),
    from: one(sp.from),
    to: one(sp.to),
  };
  const filter: CheckListFilter = {
    q: f.q || undefined,
    status: (STATUSES as string[]).includes(f.status) ? (f.status as CheckStatus) : undefined,
    overall: (OVERALL as string[]).includes(f.overall) ? (f.overall as OverallStatus) : undefined,
    deviceType: f.device || undefined,
    from: day(f.from),
    to: day(f.to, true),
  };
  const [{ total, rows }, catalog] = await Promise.all([
    listChecks(ctx.db, filter),
    getWizardCatalog(),
  ]);
  const select = "h-9 rounded-md border bg-white px-2 text-sm";

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle", { org: ctx.org.name })}</p>
        </div>
        <Button asChild>
          <Link href="/kontrol">
            <Plus aria-hidden />
            {t("newCheck")}
          </Link>
        </Button>
      </div>

      <form
        method="get"
        className="mb-4 grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-7"
        data-testid="history-filter"
      >
        <label className="flex flex-col gap-1 text-xs font-medium lg:col-span-2">
          {t("search")}
          <input
            name="q"
            defaultValue={f.q}
            placeholder={t("searchPlaceholder")}
            className={select}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t("overall")}
          <select name="overall" defaultValue={f.overall} className={select}>
            <option value="">{t("all")}</option>
            {OVERALL.map((o) => (
              <option key={o} value={o}>
                {tOutcome(o)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t("status")}
          <select name="status" defaultValue={f.status} className={select}>
            <option value="">{t("all")}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {tStatus(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t("device")}
          <select name="device" defaultValue={f.device} className={select}>
            <option value="">{t("all")}</option>
            {catalog.map((d) => (
              <option key={d.code} value={d.code}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t("from")}
          <input type="date" name="from" defaultValue={f.from} className={select} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t("to")}
          <input type="date" name="to" defaultValue={f.to} className={select} />
        </label>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-7">
          <Button type="submit" variant="secondary">
            {t("filter")}
          </Button>
          <Link href="/kontroller" className="text-sm text-muted-foreground hover:underline">
            {t("clear")}
          </Link>
          <span className="ml-auto text-xs text-muted-foreground">
            {t("total", { count: total })}
          </span>
        </div>
      </form>

      {rows.length === 0 ? (
        <p
          className="rounded-xl border bg-white p-6 text-sm text-muted-foreground"
          data-testid="history-empty"
        >
          {t("empty")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-sm" data-testid="history-table">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">{t("cols.date")}</th>
                <th className="px-4 py-2 font-medium">{t("cols.operation")}</th>
                <th className="px-4 py-2 font-medium">{t("cols.reference")}</th>
                <th className="px-4 py-2 font-medium">{t("cols.overall")}</th>
                <th className="px-4 py-2 font-medium">{t("cols.status")}</th>
                <th className="px-4 py-2 font-medium">{t("cols.evidence")}</th>
                <th className="px-4 py-2 font-medium">{t("cols.user")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-muted/30" data-testid="history-row">
                  <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                    {format.dateTime(r.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td className="px-4 py-3">
                    <Link href={`/kontroller/${r.id}`} className="font-medium hover:underline">
                      {r.operation.name}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {r.operation.deviceType.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{r.reference ?? "—"}</td>
                  <td className="px-4 py-3">
                    <OutcomeChip value={r.overallStatus} label={tOutcome(r.overallStatus)} />
                  </td>
                  <td className="px-4 py-3">
                    <CheckStatusChip status={r.status} label={tStatus(r.status)} />
                  </td>
                  <td className="px-4 py-3 text-center">{r._count.evidence}</td>
                  <td className="px-4 py-3 text-xs">{r.user.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
