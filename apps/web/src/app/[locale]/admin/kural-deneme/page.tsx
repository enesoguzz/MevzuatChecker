import { evaluateOperation, loadEngineSnapshot } from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import type { EngineResult, Finding } from "@uyumkontrol/rules-engine";
import type { OverallStatus } from "@uyumkontrol/shared";
import { getTranslations } from "next-intl/server";
import { Field } from "@/components/admin/field";
import { PageHeader, Section } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { requirePlatformAdmin } from "@/server/session";
import {
  PARAM_PREFIX,
  parseTrialOrg,
  parseTrialParams,
  type SearchParams,
} from "@/server/rule-trial";

const OUTCOME_VARIANT = {
  compliant: "success",
  conditional: "info",
  risky: "warning",
  non_compliant: "danger",
  not_evaluated: "muted",
} as const;

function OutcomeBadge({ value, label }: { value: OverallStatus; label: string }) {
  return (
    <Badge variant={OUTCOME_VARIANT[value]} data-outcome={value}>
      {label}
    </Badge>
  );
}

const values = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export default async function RuleTrialPage({
  searchParams,
}: PageProps<"/[locale]/admin/kural-deneme">) {
  await requirePlatformAdmin();
  const sp = (await searchParams) as SearchParams;
  const t = await getTranslations("Admin");
  const tOutcome = await getTranslations("Outcome");
  const tStatus = await getTranslations("Status");
  const db = getPrisma();

  const opId = values(sp.op)[0] ?? "";
  const includeDrafts = values(sp.drafts)[0] === "on";
  const run = values(sp.run)[0] === "1";

  const [operations, regulations] = await Promise.all([
    db.operation.findMany({
      where: { status: { not: "archived" } },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, status: true },
    }),
    db.regulation.findMany({
      where: { status: { not: "archived" } },
      orderBy: { code: "asc" },
      select: { code: true, name: true },
    }),
  ]);

  // Formu çizmek için işlem tanımı taslak modda yüklenir; değerlendirme seçilen moda göre yapılır.
  const form = opId ? await loadEngineSnapshot(db, opId, { includeDrafts: true }) : null;
  const parameters = form?.operation.parameters ?? [];
  const org = parseTrialOrg(sp);
  const evaluation =
    run && form
      ? await evaluateOperation(db, {
          operationId: opId,
          orgProfile: org,
          params: parseTrialParams(parameters, sp),
          includeDrafts,
        })
      : null;

  return (
    <>
      <PageHeader title={t("trial.title")} />
      <p className="mb-6 max-w-3xl text-sm text-muted-foreground">{t("trial.intro")}</p>

      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-72">
          <Field label={t("trial.operation")} htmlFor="op">
            <NativeSelect id="op" name="op" defaultValue={opId} required>
              <option value="">{t("common.select")}</option>
              {operations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} — {o.name}
                  {o.status !== "published" ? ` (${tStatus(o.status)})` : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        <Button type="submit" variant="outline">
          {t("trial.chooseOperation")}
        </Button>
      </form>

      {opId && !form && <p className="text-sm text-red-700">{t("trial.operationNotFound")}</p>}

      {form && (
        <form method="get" className="flex max-w-3xl flex-col gap-6" data-testid="trial-form">
          <input type="hidden" name="op" value={opId} />
          <input type="hidden" name="run" value="1" />

          <fieldset className="flex flex-col gap-4 rounded-md border p-4">
            <legend className="px-1 text-sm font-semibold">{t("trial.params")}</legend>
            {parameters.length === 0 && (
              <p className="text-sm text-muted-foreground">{t("trial.noParams")}</p>
            )}
            {parameters.map((p) => {
              const name = PARAM_PREFIX + p.key;
              const current = values(sp[name]);
              const label = `${p.label} (${p.key})${p.required ? " *" : ""}`;
              if (p.type === "multi_enum") {
                return (
                  <fieldset key={p.key} className="flex flex-col gap-1.5">
                    <legend className="mb-1 text-sm font-medium">{label}</legend>
                    {p.options.map((o) => (
                      <label key={o.value} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          name={name}
                          value={o.value}
                          defaultChecked={current.includes(o.value)}
                        />
                        {o.label}
                      </label>
                    ))}
                  </fieldset>
                );
              }
              if (p.type === "enum" || p.type === "bool") {
                const opts =
                  p.type === "bool"
                    ? [
                        { value: "true", label: t("common.yes") },
                        { value: "false", label: t("common.no") },
                      ]
                    : p.options;
                return (
                  <Field key={p.key} label={label} htmlFor={name} hint={p.helpText ?? undefined}>
                    <NativeSelect id={name} name={name} defaultValue={current[0] ?? ""}>
                      <option value="">{t("trial.empty")}</option>
                      {opts.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                );
              }
              return (
                <Field key={p.key} label={label} htmlFor={name} hint={p.helpText ?? undefined}>
                  <Input
                    id={name}
                    name={name}
                    type={p.type === "number" ? "number" : "text"}
                    step="any"
                    defaultValue={current[0] ?? ""}
                  />
                </Field>
              );
            })}
          </fieldset>

          <fieldset className="flex flex-col gap-4 rounded-md border p-4">
            <legend className="px-1 text-sm font-semibold">{t("trial.org")}</legend>
            <Field label={t("trial.sector")} htmlFor="sector" hint={t("trial.sectorHint")}>
              <Input id="sector" name="sector" defaultValue={values(sp.sector)[0] ?? ""} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="critical"
                defaultChecked={org.isCriticalInfrastructure}
              />
              {t("trial.critical")}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="personal" defaultChecked={org.processesPersonalData} />
              {t("trial.personal")}
            </label>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 text-sm font-medium">{t("trial.regulations")}</legend>
              {regulations.map((r) => (
                <label key={r.code} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="reg"
                    value={r.code}
                    defaultChecked={org.regulations.includes(r.code)}
                  />
                  {r.code} — {r.name}
                </label>
              ))}
            </fieldset>
          </fieldset>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="drafts" defaultChecked={includeDrafts} />
            {t("trial.includeDrafts")}
          </label>

          <div>
            <Button type="submit">{t("trial.run")}</Button>
          </div>
        </form>
      )}

      {run && form && !evaluation && (
        <p className="mt-6 text-sm text-red-700" data-testid="trial-result">
          {t("trial.operationNotPublished")}
        </p>
      )}

      {evaluation && (
        <div data-testid="trial-result">
          {evaluation.output.ok ? (
            <Result
              result={evaluation.output.result}
              includeDrafts={includeDrafts}
              t={t}
              tOutcome={tOutcome}
            />
          ) : (
            <Section title={t("trial.errorTitle")}>
              <ul className="list-disc pl-5 text-sm text-red-700">
                {evaluation.output.paramErrors.map((e) => (
                  <li key={`${e.key}-${e.code}`}>
                    {e.key}: {t(`trial.paramErrors.${e.code}`)}
                  </li>
                ))}
                {evaluation.output.error === "invalid_snapshot" && (
                  <li>{t("trial.invalidSnapshot")}</li>
                )}
              </ul>
            </Section>
          )}
        </div>
      )}
    </>
  );
}

type T = Awaited<ReturnType<typeof getTranslations<"Admin">>>;
type TOutcome = Awaited<ReturnType<typeof getTranslations<"Outcome">>>;

function Result({
  result,
  includeDrafts,
  t,
  tOutcome,
}: {
  result: EngineResult;
  includeDrafts: boolean;
  t: T;
  tOutcome: TOutcome;
}) {
  return (
    <>
      <Section title={t("trial.resultTitle")}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm">{t("trial.overall")}</span>
          <span className="text-lg" data-testid="overall-status">
            <OutcomeBadge value={result.overallStatus} label={tOutcome(result.overallStatus)} />
          </span>
          {includeDrafts && <Badge variant="warning">{t("trial.draftsIncluded")}</Badge>}
        </div>
        <p className="text-xs text-muted-foreground">
          {t("trial.meta", {
            engine: result.engineVersion,
            updated: result.contentUpdatedAt ?? "—",
          })}
        </p>
        {result.findings.length === 0 && (
          <p className="text-sm text-muted-foreground">{t("trial.noFindings")}</p>
        )}
      </Section>

      {result.findings.length > 0 && (
        <Section title={t("trial.findings")}>
          {result.findings.map((f) => (
            <FindingCard key={f.ruleId} f={f} t={t} tOutcome={tOutcome} />
          ))}
        </Section>
      )}

      {result.excluded.length > 0 && (
        <Section title={t("trial.excluded")}>
          <p className="text-sm text-muted-foreground">{t("trial.excludedHint")}</p>
          <ul className="list-disc pl-5 text-sm">
            {result.excluded.map((e) => (
              <li key={e.ruleKey}>
                {e.ruleKey} v{e.ruleVersion}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t("trial.ruleVersions")}>
        {result.ruleVersions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("trial.noRules")}</p>
        ) : (
          <p className="text-sm" data-testid="rule-versions">
            {result.ruleVersions.map((r) => `${r.ruleKey} v${r.version}`).join(", ")}
          </p>
        )}
      </Section>
    </>
  );
}

function FindingCard({ f, t, tOutcome }: { f: Finding; t: T; tOutcome: TOutcome }) {
  const list = (title: string, items: string[]) =>
    items.length > 0 && (
      <div>
        <p className="text-xs font-semibold uppercase text-muted-foreground">{title}</p>
        <ul className="list-disc pl-5 text-sm">
          {items.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>
    );
  return (
    <article className="flex flex-col gap-3 rounded-md border p-4" data-testid="finding">
      <div className="flex flex-wrap items-center gap-2">
        <OutcomeBadge value={f.outcome} label={tOutcome(f.outcome)} />
        <span className="font-medium">
          {f.control.code} — {f.control.title}
        </span>
        <span className="text-xs text-muted-foreground">
          {f.ruleKey} v{f.ruleVersion}
        </span>
      </div>
      <div>
        <p className="text-xs font-semibold uppercase text-muted-foreground">
          {t("trial.articles")}
        </p>
        <ul className="list-disc pl-5 text-sm">
          {f.articles.map((a) => (
            <li key={a.id}>
              {a.regulationCode} {a.number} — {a.title}
            </li>
          ))}
        </ul>
      </div>
      {list(t("trial.mustDo"), f.mustDo)}
      {list(t("trial.mustNotDo"), f.mustNotDo)}
      {list(t("trial.evidence"), f.evidenceRequired)}
    </article>
  );
}
