import type { StoredCheckResult } from "@uyumkontrol/content";
import type { ArticleRef, Finding } from "@uyumkontrol/rules-engine";
import type { OverallStatus } from "@uyumkontrol/shared";
import { BookOpen, ClipboardCheck, ExternalLink, FileCheck2, ListChecks, Ban } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { OUTCOME_RANK, OUTCOME_STYLE, OutcomeChip } from "./outcome";

export interface ArticleDetail {
  body: string;
  level: number | null;
}

interface ArticleRow {
  article: ArticleRef;
  outcome: OverallStatus;
  controls: string[];
}

/** Madde bazında en kötü sonuç ve maddeye dayanan kontroller; mevzuat bazında gruplanmış. */
function groupArticles(findings: Finding[]) {
  const byId = new Map<string, ArticleRow>();
  for (const f of findings) {
    for (const a of f.articles) {
      const row = byId.get(a.id);
      if (!row) {
        byId.set(a.id, { article: a, outcome: f.outcome, controls: [f.control.title] });
      } else {
        if (OUTCOME_RANK[f.outcome] > OUTCOME_RANK[row.outcome]) row.outcome = f.outcome;
        if (!row.controls.includes(f.control.title)) row.controls.push(f.control.title);
      }
    }
  }
  const regs = new Map<string, { code: string; name: string; rows: ArticleRow[] }>();
  for (const row of byId.values()) {
    const a = row.article;
    const g = regs.get(a.regulationCode) ?? {
      code: a.regulationCode,
      name: a.regulationName,
      rows: [],
    };
    g.rows.push(row);
    regs.set(a.regulationCode, g);
  }
  return [...regs.values()]
    .map((g) => ({ ...g, rows: g.rows.sort((x, y) => x.article.sortOrder - y.article.sortOrder) }))
    .sort((x, y) => x.code.localeCompare(y.code));
}

/** Kontrol bazında gruplama: aynı kontrole ait birden çok bulgu tek kartta. */
function groupByControl(findings: Finding[]) {
  const map = new Map<
    string,
    { control: Finding["control"]; outcome: OverallStatus; items: Finding[] }
  >();
  for (const f of findings) {
    const g = map.get(f.control.id) ?? { control: f.control, outcome: f.outcome, items: [] };
    if (OUTCOME_RANK[f.outcome] > OUTCOME_RANK[g.outcome]) g.outcome = f.outcome;
    g.items.push(f);
    map.set(f.control.id, g);
  }
  return [...map.values()].sort((a, b) => OUTCOME_RANK[b.outcome] - OUTCOME_RANK[a.outcome]);
}

/** Yap / Yapma / Kanıt listeleri: tekrarlar atılır, her madde en kötü sonucuyla işaretlenir. */
function collect(findings: Finding[], pick: (f: Finding) => string[]) {
  const map = new Map<string, OverallStatus>();
  for (const f of [...findings].sort((a, b) => OUTCOME_RANK[b.outcome] - OUTCOME_RANK[a.outcome])) {
    for (const s of pick(f)) if (!map.has(s)) map.set(s, f.outcome);
  }
  return [...map.entries()];
}

export async function ResultView({
  stored,
  details,
  editHref,
  demo,
  compact,
  children,
}: {
  stored: StoredCheckResult;
  details: Map<string, ArticleDetail>;
  editHref?: string;
  demo?: boolean;
  /** Dar sütunda (kayıt detayı) listeler tek sütuna iner. */
  compact?: boolean;
  /** Durum panelinin altına eklenen içerik (ör. kaydet formu, kayıt durumu). */
  children?: ReactNode;
}) {
  const t = await getTranslations("Check.result");
  const tOutcome = await getTranslations("Outcome");
  const tApp = await getTranslations("App");
  const format = await getFormatter();
  const r = stored.engine;
  const style = OUTCOME_STYLE[r.overallStatus];
  const Icon = style.icon;
  const regGroups = groupArticles(r.findings);
  const articleCount = regGroups.reduce((n, g) => n + g.rows.length, 0);
  const controls = groupByControl(r.findings);
  const lists = [
    {
      key: "todo",
      title: t("todo"),
      icon: ListChecks,
      items: collect(r.findings, (f) => f.mustDo),
    },
    { key: "dont", title: t("dont"), icon: Ban, items: collect(r.findings, (f) => f.mustNotDo) },
    {
      key: "evidence",
      title: t("evidence"),
      icon: FileCheck2,
      items: collect(r.findings, (f) => f.evidenceRequired),
    },
  ] as const;
  const date = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "—";

  return (
    <div className="flex flex-col gap-6" data-testid="check-result">
      {demo && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          {tApp("demoNotice")}
        </p>
      )}

      <section className={cn("rounded-2xl border-2 p-5 sm:p-6", style.panel)}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <Icon className={cn("mt-0.5 size-12 shrink-0", style.text)} aria-hidden />
            <div className="flex flex-col gap-1">
              <p className={cn("text-xs font-semibold tracking-wide uppercase", style.text)}>
                {t("overall")}
              </p>
              <p
                className={cn("text-3xl font-bold tracking-tight", style.text)}
                data-testid="overall-status"
                data-outcome={r.overallStatus}
              >
                {tOutcome(r.overallStatus)}
              </p>
              <p className={cn("max-w-2xl text-sm", style.text)}>
                {t(`explain.${r.overallStatus}`)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("counts", {
                  findings: r.findings.length,
                  regs: regGroups.length,
                  articles: articleCount,
                })}
              </p>
            </div>
          </div>
        </div>
        <div className="mt-5 rounded-xl border bg-white/70 p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t("input")}
            </p>
            {editHref && (
              <a href={editHref} className="text-xs font-medium underline underline-offset-2">
                {t("edit")}
              </a>
            )}
          </div>
          <p className="font-medium" data-testid="checked-operation">
            {stored.deviceType.name} · {stored.operation.name}
          </p>
          {stored.params.length > 0 && (
            <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {stored.params.map((p) => (
                <div key={p.key} className="flex justify-between gap-3 border-b border-dashed py-1">
                  <dt className="text-muted-foreground">{p.label}</dt>
                  <dd className="text-right font-medium">{p.value.join(", ")}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {children}
      </section>

      {r.findings.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ClipboardCheck className="size-5" aria-hidden />
            {t("actionsTitle")}
          </h2>
          <div className={cn("grid gap-4", compact ? "xl:grid-cols-3" : "md:grid-cols-3")}>
            {lists.map((l) => (
              <div
                key={l.key}
                className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-sm"
                data-testid={`list-${l.key}`}
              >
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <l.icon className="size-4" aria-hidden />
                  {l.title}
                </p>
                {l.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground">—</p>
                ) : (
                  <ul className="flex flex-col gap-2 text-sm">
                    {l.items.map(([text, outcome]) => (
                      <li key={text} className="flex gap-2">
                        <span
                          className={cn(
                            "mt-1.5 size-2 shrink-0 rounded-full",
                            OUTCOME_STYLE[outcome].bar,
                          )}
                          aria-hidden
                        />
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3" data-testid="regulations">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <BookOpen className="size-5" aria-hidden />
            {t("regulations")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("regulationsHint")}</p>
        </div>
        {regGroups.length === 0 && (
          <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
            {t("noArticles")}
          </p>
        )}
        {regGroups.map((g) => (
          <div
            key={g.code}
            className="overflow-hidden rounded-xl border bg-card shadow-sm"
            data-testid={`regulation-${g.code}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-4 py-3">
              <p className="font-semibold">{g.name}</p>
              <span className="rounded-md border bg-background px-2 py-0.5 text-xs font-medium">
                {g.code}
              </span>
            </div>
            <ul className="divide-y">
              {g.rows.map(({ article: a, outcome, controls: ctl }) => {
                const d = details.get(a.id);
                return (
                  <li key={a.id} className="flex flex-col gap-2 px-4 py-3" data-testid="article">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <p className="font-medium">
                          {a.sourceUrl ? (
                            <a
                              href={a.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
                            >
                              {a.number}
                              <ExternalLink className="size-3.5" aria-label={t("source")} />
                            </a>
                          ) : (
                            a.number
                          )}{" "}
                          <span className="font-normal">— {a.title}</span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {d?.level ? `${t("level", { level: d.level })} · ` : ""}
                          {ctl.join(" · ")}
                        </p>
                      </div>
                      <OutcomeChip value={outcome} label={tOutcome(outcome)} />
                    </div>
                    {d?.body && (
                      <details className="group text-sm">
                        <summary className="cursor-pointer text-xs font-medium text-muted-foreground select-none">
                          {t("articleText")}
                        </summary>
                        <p className="mt-2 rounded-md bg-muted/50 p-3 whitespace-pre-line">
                          {d.body}
                        </p>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("findings")}</h2>
        {controls.length === 0 && (
          <p className="text-sm text-muted-foreground">{t("noFindings")}</p>
        )}
        <div className={cn("grid gap-4", !compact && "lg:grid-cols-2")}>
          {controls.map((g) => (
            <article
              key={g.control.id}
              className="relative flex flex-col gap-3 overflow-hidden rounded-xl border bg-card p-4 pl-5 shadow-sm"
              data-testid="finding"
            >
              <span
                className={cn("absolute inset-y-0 left-0 w-1.5", OUTCOME_STYLE[g.outcome].bar)}
              />
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-muted-foreground">
                    {t("control")} · {g.control.category}
                  </p>
                  <p className="font-semibold">{g.control.title}</p>
                </div>
                <OutcomeChip value={g.outcome} label={tOutcome(g.outcome)} />
              </div>
              {g.items.map((f) => (
                <div key={f.ruleId} className="flex flex-col gap-2 text-sm">
                  <FindingList title={t("todo")} items={f.mustDo} />
                  <FindingList title={t("dont")} items={f.mustNotDo} />
                  <FindingList title={t("evidence")} items={f.evidenceRequired} />
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                {t("articlesOf")}:{" "}
                {[...new Map(g.items.flatMap((f) => f.articles).map((a) => [a.id, a])).values()]
                  .map((a) => `${a.regulationCode} ${a.number}`)
                  .join(", ")}
              </p>
            </article>
          ))}
        </div>
        {r.excluded.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {t("excluded", { count: r.excluded.length })}
          </p>
        )}
      </section>

      <section className="rounded-xl border bg-muted/30 p-4 text-xs text-muted-foreground">
        <p className="mb-2 font-semibold text-foreground">{t("trace")}</p>
        <dl className="grid gap-1 sm:grid-cols-2">
          <div>
            <dt className="inline">{t("ruleVersions")}: </dt>
            <dd className="inline" data-testid="rule-versions">
              {r.ruleVersions.map((v) => `${v.ruleKey} v${v.version}`).join(", ") || "—"}
            </dd>
          </div>
          <div>
            <dt className="inline">{t("engine")}: </dt>
            <dd className="inline">{r.engineVersion}</dd>
          </div>
          <div>
            <dt className="inline">{t("contentUpdated")}: </dt>
            <dd className="inline" data-testid="content-updated">
              {date(r.contentUpdatedAt)}
            </dd>
          </div>
          <div>
            <dt className="inline">{t("evaluatedAt")}: </dt>
            <dd className="inline">{date(stored.evaluatedAt)}</dd>
          </div>
        </dl>
        {stored.attributions.map((a) => (
          <p key={a.code} className="mt-2">
            {t("attribution")} — {a.attribution}
          </p>
        ))}
        <p className="mt-2" data-testid="disclaimer">
          {tApp("disclaimer")}
        </p>
      </section>
    </div>
  );
}

function FindingList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase">{title}</p>
      <ul className="list-disc pl-5">
        {items.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </div>
  );
}

/** Sonuçta geçen maddelerin güncel (yayımlanmış) metinleri. */
export function articleIds(stored: StoredCheckResult): string[] {
  return [...new Set(stored.engine.findings.flatMap((f) => f.articles.map((a) => a.id)))];
}
