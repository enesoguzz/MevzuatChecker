import type { StoredCheckResult } from "@uyumkontrol/content";
import type { ArticleRef, Finding } from "@uyumkontrol/rules-engine";
import type { OverallStatus } from "@uyumkontrol/shared";
import { ArrowRight, ExternalLink, Paperclip, X } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Disclosure } from "@/components/ui/disclosure";
import { cn } from "@/lib/utils";
import { OUTCOME_RANK, OutcomeChip } from "./outcome";
import { DemoNotice, Verdict } from "./verdict";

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

/** Yap / Yapma / Kanıt listeleri: tekrarlar atılır, en kötü sonuçtan gelenler üstte. */
function collect(findings: Finding[], pick: (f: Finding) => string[]) {
  const sorted = [...findings].sort((a, b) => OUTCOME_RANK[b.outcome] - OUTCOME_RANK[a.outcome]);
  return [...new Set(sorted.flatMap(pick))];
}

const LISTS = [
  { key: "todo", icon: ArrowRight, tone: "text-primary", pick: (f: Finding) => f.mustDo },
  { key: "dont", icon: X, tone: "text-red-600", pick: (f: Finding) => f.mustNotDo },
  {
    key: "evidence",
    icon: Paperclip,
    tone: "text-slate-500",
    pick: (f: Finding) => f.evidenceRequired,
  },
] as const;

/** Sonuç ekranı: önce karar ve yapılacaklar, sonra dayanak; teknik ayrıntılar kapalı gelir. */
export async function ResultView({
  stored,
  details,
  demo,
  children,
}: {
  stored: StoredCheckResult;
  details: Map<string, ArticleDetail>;
  demo?: boolean;
  /** Yapılacaklar ile mevzuat arasına eklenen içerik (ör. kaydet formu, kanıtlar). */
  children?: ReactNode;
}) {
  const t = await getTranslations("Check.result");
  const tOutcome = await getTranslations("Outcome");
  const tApp = await getTranslations("App");
  const format = await getFormatter();
  const r = stored.engine;
  const regGroups = groupArticles(r.findings);
  const controls = groupByControl(r.findings);
  const lists = LISTS.map((l) => ({ ...l, items: collect(r.findings, l.pick) })).filter(
    (l) => l.items.length > 0,
  );
  const date = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "—";

  return (
    <div className="flex flex-col gap-5" data-testid="check-result">
      {demo && <DemoNotice>{tApp("demoNotice")}</DemoNotice>}

      <Verdict
        value={r.overallStatus}
        label={tOutcome(r.overallStatus)}
        explain={t(`explain.${r.overallStatus}`)}
        testId="overall-status"
      />

      {lists.length > 0 && (
        <section className="flex flex-col divide-y rounded-2xl border bg-white px-4 sm:px-5">
          {lists.map((l) => (
            <div key={l.key} className="py-4 sm:py-5" data-testid={`list-${l.key}`}>
              <h2 className="mb-2.5 text-lg font-semibold">{t(l.key)}</h2>
              <ul className="flex flex-col gap-2.5">
                {l.items.map((text) => (
                  <li key={text} className="flex gap-3">
                    <l.icon className={cn("mt-0.5 size-5 shrink-0", l.tone)} aria-hidden />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {children}

      <section className="flex flex-col gap-3" data-testid="regulations">
        <h2 className="text-lg font-semibold">{t("regulations")}</h2>
        {regGroups.length === 0 && <p className="text-muted-foreground">{t("noArticles")}</p>}
        {regGroups.map((g) => (
          <div
            key={g.code}
            className="rounded-2xl border bg-white"
            data-testid={`regulation-${g.code}`}
          >
            <h3 className="px-4 py-3 text-sm font-semibold text-muted-foreground sm:px-5">
              {g.name}
            </h3>
            {g.rows.map(({ article: a, outcome, controls: ctl }) => {
              const d = details.get(a.id);
              return (
                <Disclosure
                  key={a.id}
                  className="rounded-none border-0 border-t bg-transparent"
                  testId="article"
                  summary={
                    <>
                      <span className="mr-2 font-semibold">{a.number}</span>
                      {a.title}
                    </>
                  }
                >
                  <div className="flex flex-col gap-3 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <OutcomeChip value={outcome} label={tOutcome(outcome)} />
                      <span className="text-muted-foreground">
                        {d?.level ? `${t("level", { level: d.level })} · ` : ""}
                        {ctl.join(" · ")}
                      </span>
                    </p>
                    {d?.body && <p className="leading-relaxed whitespace-pre-line">{d.body}</p>}
                    {a.sourceUrl && (
                      <a
                        href={a.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex w-fit items-center gap-1 font-medium text-primary hover:underline"
                      >
                        {t("source")}
                        <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    )}
                  </div>
                </Disclosure>
              );
            })}
          </div>
        ))}
        {r.excluded.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t("excluded", { count: r.excluded.length })}
          </p>
        )}
        {stored.attributions.map((a) => (
          <p key={a.code} className="text-xs break-words text-muted-foreground">
            {t("attribution")}: {a.attribution}
          </p>
        ))}
      </section>

      <Disclosure
        summary={<span className="font-medium">{t("technical")}</span>}
        testId="technical"
        bodyClassName="flex flex-col gap-6 text-sm"
      >
        {stored.params.length > 0 && (
          <div>
            <h3 className="mb-2 font-semibold">{t("input")}</h3>
            <dl className="divide-y">
              {stored.params.map((p) => (
                <div key={p.key} className="flex justify-between gap-3 py-1.5">
                  <dt className="text-muted-foreground">{p.label}</dt>
                  <dd className="text-right font-medium">{p.value.join(", ")}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">{t("findings")}</h3>
          {controls.length === 0 && <p className="text-muted-foreground">{t("noFindings")}</p>}
          {controls.map((g) => (
            <article
              key={g.control.id}
              className="flex flex-col gap-2 rounded-xl border p-4"
              data-testid="finding"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-semibold">{g.control.title}</p>
                <OutcomeChip value={g.outcome} label={tOutcome(g.outcome)} />
              </div>
              {g.items.map((f) => (
                <div key={f.ruleId} className="flex flex-col gap-2">
                  <FindingList title={t("todo")} items={f.mustDo} />
                  <FindingList title={t("dont")} items={f.mustNotDo} />
                  <FindingList title={t("evidence")} items={f.evidenceRequired} />
                </div>
              ))}
              <p className="text-muted-foreground">
                {t("articlesOf")}:{" "}
                {[...new Map(g.items.flatMap((f) => f.articles).map((a) => [a.id, a])).values()]
                  .map((a) => `${a.regulationCode} ${a.number}`)
                  .join(", ")}
              </p>
            </article>
          ))}
        </div>
        <dl className="flex flex-col gap-1 break-words text-muted-foreground">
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
      </Disclosure>
    </div>
  );
}

function FindingList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="font-medium">{title}</p>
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
