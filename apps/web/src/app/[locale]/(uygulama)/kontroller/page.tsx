import { listChecks, type CheckListFilter } from "@uyumkontrol/content";
import type { CheckStatus, OverallStatus } from "@uyumkontrol/db";
import { ChevronRight } from "lucide-react";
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
  const more = [f.overall, f.status, f.device, f.from, f.to].some(Boolean);
  const field = "flex flex-col gap-1.5 text-sm font-medium";
  const input = "h-10 w-full rounded-lg border bg-white px-3 font-normal";

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <p className="mt-1 mb-6 text-muted-foreground">{t("subtitle")}</p>

      <form method="get" className="mb-5 flex flex-col gap-3" data-testid="history-filter">
        <div className="flex gap-2">
          <input
            name="q"
            aria-label={t("search")}
            defaultValue={f.q}
            placeholder={t("searchPlaceholder")}
            className="h-11 min-w-0 flex-1 rounded-xl border bg-white px-4"
          />
          <Button type="submit" className="h-11 rounded-xl px-5">
            {t("search")}
          </Button>
        </div>
        <details open={more} className="text-sm">
          <summary className="w-fit cursor-pointer font-medium text-primary">
            {t("moreFilters")}
          </summary>
          <div className="mt-3 grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-3">
            <label className={field}>
              {t("overall")}
              <select name="overall" defaultValue={f.overall} className={input}>
                <option value="">{t("all")}</option>
                {OVERALL.map((o) => (
                  <option key={o} value={o}>
                    {tOutcome(o)}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              {t("status")}
              <select name="status" defaultValue={f.status} className={input}>
                <option value="">{t("all")}</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {tStatus(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              {t("device")}
              <select name="device" defaultValue={f.device} className={input}>
                <option value="">{t("all")}</option>
                {catalog.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              {t("from")}
              <input type="date" name="from" defaultValue={f.from} className={input} />
            </label>
            <label className={field}>
              {t("to")}
              <input type="date" name="to" defaultValue={f.to} className={input} />
            </label>
          </div>
        </details>
        {(more || f.q) && (
          <p className="flex gap-3 text-sm text-muted-foreground">
            {t("total", { count: total })}
            <Link href="/kontroller" className="font-medium text-primary hover:underline">
              {t("clear")}
            </Link>
          </p>
        )}
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground" data-testid="history-empty">
          {more || f.q ? t("empty") : t("none")}
        </p>
      ) : (
        <ul
          className="divide-y overflow-hidden rounded-2xl border bg-white"
          data-testid="history-table"
        >
          {rows.map((r) => (
            <li key={r.id} data-testid="history-row">
              <Link
                href={`/kontroller/${r.id}`}
                className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 sm:px-5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {r.operation.deviceType.name} · {r.operation.name}
                  </span>
                  <span className="block text-sm break-words text-muted-foreground">
                    {[
                      r.reference,
                      format.dateTime(r.createdAt, { dateStyle: "medium", timeStyle: "short" }),
                      r.user.name,
                      r._count.evidence > 0 && t("evidenceCount", { count: r._count.evidence }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1.5 sm:flex-row sm:items-center">
                  <CheckStatusChip status={r.status} label={tStatus(r.status)} />
                  <OutcomeChip value={r.overallStatus} label={tOutcome(r.overallStatus)} />
                </span>
                <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {total > rows.length && (
        <p className="mt-3 text-sm text-muted-foreground">
          {t("truncated", { shown: rows.length, total })}
        </p>
      )}
    </div>
  );
}
