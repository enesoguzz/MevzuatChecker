import type { ScanTarget, StoredScanResult } from "@uyumkontrol/content";
import { ExternalLink, FileText } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { OutcomeChip } from "@/components/check/outcome";
import { DemoNotice, Verdict } from "@/components/check/verdict";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { summarizeScan, type FindingGroup } from "./summary";

/** Satırlarıyla birlikte açılabilen hedef sayısı; fazlası yalnızca adıyla listelenir. */
const DETAILED_TARGETS = 100;

export async function ScanResultView({
  stored,
  demo,
  reportHref,
}: {
  stored: StoredScanResult;
  reportHref: string;
  demo?: boolean;
}) {
  const t = await getTranslations("Scan");
  const tOutcome = await getTranslations("Outcome");
  const tApp = await getTranslations("App");
  const tCheck = await getTranslations("Check.result");
  const format = await getFormatter();
  const { problems, compliant, undetermined, unmatched, skipped } = summarizeScan(stored);
  const targetName = (x: Pick<ScanTarget, "kind" | "name">) =>
    x.kind === "policy" ? t("policyName", { id: x.name }) : x.name;
  const date = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "—";

  const placeNames = (targets: ScanTarget[]) => {
    const shown = targets.slice(0, 3).map(targetName).join(", ");
    return targets.length > 3
      ? t("result.placesMore", { names: shown, count: targets.length - 3 })
      : shown;
  };

  const findingCard = ({ finding: f, targets }: FindingGroup, open = false) => (
    <Disclosure
      key={f.ruleId}
      open={open}
      testId="scan-finding"
      data-rule={f.ruleKey}
      summary={
        <span className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{f.control.title}</span>
            <span className="block text-sm break-words text-muted-foreground">
              {placeNames(targets)}
            </span>
          </span>
          <OutcomeChip value={f.outcome} label={tOutcome(f.outcome)} />
        </span>
      }
      bodyClassName="flex flex-col gap-5"
    >
      {(
        [
          ["todo", f.mustDo],
          ["dont", f.mustNotDo],
          ["evidence", f.evidenceRequired],
        ] as const
      ).map(
        ([key, items]) =>
          items.length > 0 && (
            <div key={key}>
              <h4 className="mb-1 font-semibold">{tCheck(key)}</h4>
              <ul className="list-disc pl-5">
                {items.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          ),
      )}
      <div>
        <h4 className="mb-1.5 font-semibold">{t("result.targets", { count: targets.length })}</h4>
        <ul className="flex flex-col gap-1.5">
          {targets.slice(0, DETAILED_TARGETS).map((x) => (
            <li key={`${x.kind}:${x.name}`}>
              <TargetDetails
                target={x}
                title={targetName(x)}
                defaultsLabel={t("result.defaults")}
              />
            </li>
          ))}
        </ul>
        {targets.length > DETAILED_TARGETS && (
          <p className="mt-2 text-sm">
            {targets.slice(DETAILED_TARGETS).map(targetName).join(", ")}
          </p>
        )}
      </div>
      <div data-testid="scan-articles">
        <h4 className="mb-1 font-semibold">{tCheck("articlesOf")}</h4>
        <ul className="flex flex-col gap-0.5 text-sm">
          {f.articles.map((a) => (
            <li key={a.id}>
              {a.sourceUrl ? (
                <a
                  href={a.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary hover:underline"
                >
                  {a.regulationCode} {a.number}
                  <ExternalLink className="ml-1 inline size-3" aria-label={tCheck("source")} />
                </a>
              ) : (
                <span className="font-medium">
                  {a.regulationCode} {a.number}
                </span>
              )}{" "}
              {a.title}
            </li>
          ))}
        </ul>
      </div>
    </Disclosure>
  );

  const sectionTitle = (title: string, hint?: string) => (
    <>
      <span className="block font-semibold">{title}</span>
      {hint && <span className="block text-sm text-muted-foreground">{hint}</span>}
    </>
  );

  return (
    <div className="flex flex-col gap-5" data-testid="scan-result">
      {demo && <DemoNotice>{tApp("demoNotice")}</DemoNotice>}
      <Verdict
        value={stored.overallStatus}
        label={tOutcome(stored.overallStatus)}
        explain={t(`result.explain.${stored.overallStatus}`)}
        testId="scan-status"
      >
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="font-medium">
            {t("result.counts", {
              targets: stored.targets.length,
              problems: problems.length,
              unknown: undetermined.length,
            })}
          </p>
          <Button asChild size="lg">
            <a href={reportHref} data-testid="report-download">
              <FileText aria-hidden />
              {t("report.download")}
            </a>
          </Button>
        </div>
      </Verdict>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("result.problems")}</h2>
        {problems.length === 0 && <p className="text-muted-foreground">{t("result.noProblems")}</p>}
        {problems.map((g, i) => findingCard(g, i === 0))}
      </section>

      {/* Kapalı gelen bölümler: başlıkları her zaman görünür, sonuç dışında kalan hiçbir şey gizlenmez. */}
      <div className="flex flex-col gap-3">
        {undetermined.length > 0 && (
          <Disclosure
            testId="scan-undetermined"
            open={problems.length === 0}
            summary={sectionTitle(
              t("result.undetermined", { count: undetermined.length }),
              t("result.undeterminedHint"),
            )}
            bodyClassName="divide-y py-0 sm:py-0"
          >
            {undetermined.map((x) => (
              <div key={`${x.kind}:${x.name}`} className="flex flex-col gap-2 py-4 text-sm">
                <TargetDetails
                  target={x}
                  title={targetName(x)}
                  defaultsLabel={t("result.defaults")}
                />
                <ul className="list-disc pl-5">
                  {x.unknown.map((u) => (
                    <li key={u.key}>
                      {u.label}
                      {u.maybe.length > 0 && ` (${u.maybe.join(", ")})`}: {t(`reason.${u.reason}`)}
                    </li>
                  ))}
                </ul>
                <p className="text-muted-foreground">
                  {t("result.pendingControls")}:{" "}
                  {[
                    ...new Set(
                      x.undetermined.map((id) => stored.undeterminedRules[id]!.control.title),
                    ),
                  ].join(" · ")}
                </p>
              </div>
            ))}
          </Disclosure>
        )}

        {compliant.length > 0 && (
          <Disclosure
            testId="scan-compliant"
            summary={sectionTitle(t("result.compliant", { count: compliant.length }))}
            bodyClassName="flex flex-col gap-3"
          >
            {compliant.map((g) => findingCard(g))}
          </Disclosure>
        )}

        <Disclosure
          testId="scan-not-evaluated"
          summary={sectionTitle(t("result.outOfScope"), t("result.outOfScopeHint"))}
          bodyClassName="text-sm"
        >
          <dl className="flex flex-col gap-2">
            {stored.unpublished.map((u) => (
              <div key={u.operationCode}>
                <dt className="inline font-medium">
                  {t(`operation.${u.operationCode}` as "operation.FW_POLICY_ADD")}:{" "}
                </dt>
                <dd className="inline">{t("result.unpublished", { count: u.targets })}</dd>
              </div>
            ))}
            {unmatched.length > 0 && (
              <div>
                <dt className="inline font-medium">{t("result.unmatched")}: </dt>
                <dd className="inline break-words">{unmatched.map(targetName).join(", ")}</dd>
              </div>
            )}
            {[...skipped].map(([reason, list]) => (
              <div key={reason}>
                <dt className="inline font-medium">{t(`skip.${reason}` as "skip.shutdown")}: </dt>
                <dd className="inline break-words">{list.map(targetName).join(", ")}</dd>
              </div>
            ))}
            {stored.ignoredSections.length > 0 && (
              <div>
                <dt className="font-medium">
                  {t("result.ignored", { count: stored.ignoredSections.length })}
                </dt>
                <dd className="mt-1 font-mono text-xs leading-6 break-words">
                  {stored.ignoredSections.map((s) => s.name).join(" · ")}
                </dd>
              </div>
            )}
          </dl>
        </Disclosure>

        <Disclosure
          summary={sectionTitle(tCheck("technical"))}
          bodyClassName="flex flex-col gap-1 text-sm break-words text-muted-foreground"
        >
          <p>
            {tCheck("ruleVersions")}:{" "}
            {stored.ruleVersions.map((v) => `${v.ruleKey} v${v.version}`).join(", ") || "—"}
          </p>
          <p>
            {tCheck("engine")}: {stored.engineVersion} · {t("result.parser")}:{" "}
            {stored.parserVersion}
          </p>
          <p>
            {tCheck("contentUpdated")}: {date(stored.contentUpdatedAt)} · {tCheck("evaluatedAt")}:{" "}
            {date(stored.evaluatedAt)}
          </p>
        </Disclosure>
      </div>
      {stored.attributions.map((a) => (
        <p key={a.code} className="text-xs break-words text-muted-foreground">
          {tCheck("attribution")}: {a.attribution}
        </p>
      ))}
    </div>
  );
}

/** Hedef adı; açılınca maskeli config'den ilgili satırlar (satır numarasıyla). */
function TargetDetails({
  target,
  title,
  defaultsLabel,
}: {
  target: ScanTarget;
  title: string;
  defaultsLabel: string;
}) {
  return (
    <details className="rounded-lg border bg-slate-50 px-3 py-2 text-sm" data-testid="scan-target">
      <summary className="cursor-pointer break-all">
        <span className="font-medium">{title}</span>
        {target.detail && <span className="text-muted-foreground"> · {target.detail}</span>}
      </summary>
      <div className="mt-2 overflow-x-auto rounded bg-slate-900 p-3 font-mono text-xs leading-5 text-slate-100">
        {target.lines.map((l) => (
          <div key={l.n} className="whitespace-pre">
            <span className="mr-3 inline-block w-10 text-right text-slate-400 select-none">
              {l.n}
            </span>
            {l.text}
          </div>
        ))}
      </div>
      {target.defaults.length > 0 && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {defaultsLabel}: {target.defaults.join(", ")}
        </p>
      )}
    </details>
  );
}
