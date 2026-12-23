import type { ScanTarget, StoredScanResult } from "@uyumkontrol/content";
import type { Finding } from "@uyumkontrol/rules-engine";
import { CircleHelp, ExternalLink } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { OUTCOME_RANK, OUTCOME_STYLE, OutcomeChip } from "@/components/check/outcome";
import { cn } from "@/lib/utils";

/** Satırlarıyla birlikte açılabilen hedef sayısı; fazlası yalnızca adıyla listelenir. */
const DETAILED_TARGETS = 100;

interface FindingGroup {
  finding: Finding;
  targets: ScanTarget[];
}

/** Aynı kurala takılan hedefler (ör. 40 port) tek bulguda toplanır; en kötü sonuç üstte. */
function groupFindings(stored: StoredScanResult): FindingGroup[] {
  const map = new Map<string, FindingGroup>();
  for (const target of stored.targets) {
    for (const id of target.findings) {
      const g = map.get(id);
      if (g) g.targets.push(target);
      else map.set(id, { finding: stored.rules[id]!, targets: [target] });
    }
  }
  return [...map.values()].sort(
    (a, b) =>
      OUTCOME_RANK[b.finding.outcome] - OUTCOME_RANK[a.finding.outcome] ||
      b.finding.priority - a.finding.priority ||
      (a.finding.ruleKey < b.finding.ruleKey ? -1 : 1),
  );
}

export async function ScanResultView({
  stored,
  demo,
}: {
  stored: StoredScanResult;
  demo?: boolean;
}) {
  const t = await getTranslations("Scan");
  const tOutcome = await getTranslations("Outcome");
  const tApp = await getTranslations("App");
  const tCheck = await getTranslations("Check.result");
  const format = await getFormatter();
  const style = OUTCOME_STYLE[stored.overallStatus];
  const Icon = style.icon;
  const groups = groupFindings(stored);
  const problems = groups.filter((g) => g.finding.outcome !== "compliant");
  const compliant = groups.filter((g) => g.finding.outcome === "compliant");
  const undetermined = stored.targets.filter((x) => x.undetermined.length > 0);
  const unmatched = stored.targets.filter(
    (x) => x.findings.length === 0 && x.undetermined.length === 0,
  );
  const skipped = new Map<string, StoredScanResult["skipped"]>();
  for (const s of stored.skipped) skipped.set(s.reason, [...(skipped.get(s.reason) ?? []), s]);
  const targetName = (x: Pick<ScanTarget, "kind" | "name">) =>
    x.kind === "policy" ? t("policyName", { id: x.name }) : x.name;
  const date = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "—";

  const findingCard = ({ finding: f, targets }: FindingGroup) => (
    <article
      key={f.ruleId}
      className="relative flex flex-col gap-4 overflow-hidden rounded-xl border bg-card p-4 pl-6 shadow-sm"
      data-testid="scan-finding"
      data-rule={f.ruleKey}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1.5", OUTCOME_STYLE[f.outcome].bar)} />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">
            {stored.operations[targets[0]!.operationCode]?.deviceType} · {f.control.category}
          </p>
          <h3 className="font-semibold">{f.control.title}</h3>
        </div>
        <OutcomeChip value={f.outcome} label={tOutcome(f.outcome)} />
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold text-muted-foreground uppercase">
          {t("result.targets", { count: targets.length })}
        </p>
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
      <div className="grid gap-4 text-sm md:grid-cols-3">
        {(
          [
            [tCheck("todo"), f.mustDo],
            [tCheck("dont"), f.mustNotDo],
            [tCheck("evidence"), f.evidenceRequired],
          ] as const
        ).map(
          ([title, items]) =>
            items.length > 0 && (
              <div key={title}>
                <p className="text-xs font-semibold text-muted-foreground uppercase">{title}</p>
                <ul className="list-disc pl-5">
                  {items.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            ),
        )}
      </div>
      <div className="border-t pt-3 text-sm" data-testid="scan-articles">
        <p className="text-xs font-semibold text-muted-foreground uppercase">
          {tCheck("articlesOf")}
        </p>
        <ul>
          {f.articles.map((a) => (
            <li key={a.id}>
              <span className="font-medium">
                {a.regulationCode}{" "}
                {a.sourceUrl ? (
                  <a
                    href={a.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline underline-offset-2"
                  >
                    {a.number}
                    <ExternalLink className="size-3" aria-label={tCheck("source")} />
                  </a>
                ) : (
                  a.number
                )}
              </span>{" "}
              {a.title}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );

  return (
    <div className="flex flex-col gap-6" data-testid="scan-result">
      {demo && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          {tApp("demoNotice")}
        </p>
      )}
      <section
        className={cn("flex items-start gap-4 rounded-2xl border-2 p-5 sm:p-6", style.panel)}
      >
        <Icon className={cn("mt-0.5 size-12 shrink-0", style.text)} aria-hidden />
        <div className={style.text}>
          <p className="text-xs font-semibold tracking-wide uppercase">{tCheck("overall")}</p>
          <p
            className="text-3xl font-bold tracking-tight"
            data-testid="scan-status"
            data-outcome={stored.overallStatus}
          >
            {tOutcome(stored.overallStatus)}
          </p>
          <p className="max-w-2xl text-sm">{t(`result.explain.${stored.overallStatus}`)}</p>
          <p className="mt-2 text-sm font-medium">
            {t("result.counts", {
              targets: stored.targets.length,
              problems: problems.length,
              unknown: undetermined.length,
            })}
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("result.problems")}</h2>
        {problems.length === 0 && (
          <p className="text-sm text-muted-foreground">{t("result.noProblems")}</p>
        )}
        {problems.map(findingCard)}
      </section>

      {undetermined.length > 0 && (
        <section className="flex flex-col gap-3" data-testid="scan-undetermined">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <CircleHelp className="size-5" aria-hidden />
              {t("result.undetermined")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("result.undeterminedHint")}</p>
          </div>
          <ul className="divide-y rounded-xl border bg-white text-sm">
            {undetermined.map((x) => (
              <li key={`${x.kind}:${x.name}`} className="flex flex-col gap-1 px-4 py-3">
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
                <p className="text-xs text-muted-foreground">
                  {t("result.pendingControls")}:{" "}
                  {[
                    ...new Set(
                      x.undetermined.map((id) => stored.undeterminedRules[id]!.control.title),
                    ),
                  ].join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {compliant.length > 0 && (
        <details className="flex flex-col" data-testid="scan-compliant">
          <summary className="cursor-pointer text-lg font-semibold">
            {t("result.compliant", { count: compliant.length })}
          </summary>
          <div className="mt-3 flex flex-col gap-3">{compliant.map(findingCard)}</div>
        </details>
      )}

      <section
        className="rounded-xl border bg-white p-4 text-sm sm:p-5"
        data-testid="scan-not-evaluated"
      >
        <h2 className="mb-1 font-semibold">{t("result.outOfScope")}</h2>
        <p className="mb-3 text-muted-foreground">{t("result.outOfScopeHint")}</p>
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
        </dl>
        {stored.ignoredSections.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer font-medium">
              {t("result.ignored", { count: stored.ignoredSections.length })}
            </summary>
            <p className="mt-2 font-mono text-xs leading-6 break-words">
              {stored.ignoredSections.map((s) => s.name).join(" · ")}
            </p>
          </details>
        )}
      </section>

      <section className="rounded-xl border bg-muted/30 p-4 text-xs text-muted-foreground">
        <p className="mb-2 font-semibold text-foreground">{tCheck("trace")}</p>
        <p>
          {tCheck("ruleVersions")}:{" "}
          {stored.ruleVersions.map((v) => `${v.ruleKey} v${v.version}`).join(", ") || "—"}
        </p>
        <p>
          {tCheck("engine")}: {stored.engineVersion} · {t("result.parser")}: {stored.parserVersion}
        </p>
        <p>
          {tCheck("contentUpdated")}: {date(stored.contentUpdatedAt)} · {tCheck("evaluatedAt")}:{" "}
          {date(stored.evaluatedAt)}
        </p>
        {stored.attributions.map((a) => (
          <p key={a.code} className="mt-2">
            {tCheck("attribution")} — {a.attribution}
          </p>
        ))}
        <p className="mt-2">{tApp("disclaimer")}</p>
      </section>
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
    <details
      className="rounded-md border bg-muted/30 px-3 py-1.5 text-sm"
      data-testid="scan-target"
    >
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
