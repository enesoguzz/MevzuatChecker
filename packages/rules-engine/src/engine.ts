import { OUTCOME_SEVERITY, type OverallStatus } from "@uyumkontrol/shared";
import { evaluateConditionTri } from "./evaluate-condition";
import type {
  EngineInput,
  EngineOutput,
  ExcludedFinding,
  Finding,
  RuleSnapshot,
  UndeterminedRule,
} from "./types";
import { validateParams } from "./validate-params";
import { worstOutcome } from "./worst-outcome";

/** Çıktı biçimi ya da değerlendirme anlamı değişince artırılır; kontrol kayıtlarında saklanır. */
export const ENGINE_VERSION = "1.2.0";

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Bulgu sırası: öncelik ↓, sonuç ağırlığı ↓, kural anahtarı ↑ (deterministik). */
export function compareFindings(a: Finding, b: Finding): number {
  return (
    b.priority - a.priority ||
    OUTCOME_SEVERITY[b.outcome] - OUTCOME_SEVERITY[a.outcome] ||
    byString(a.ruleKey, b.ruleKey) ||
    b.ruleVersion - a.ruleVersion
  );
}

/**
 * Uyum kararını veren kural motoru. Saf fonksiyon: yan etkisi yok, saat/rastgelelik/IO kullanmaz;
 * aynı girdi her zaman aynı çıktıyı üretir.
 *
 * 1. Parametreler işlemin şemasına göre doğrulanır (hata varsa sonuç üretilmez).
 * 2. İşleme ait her kuralın koşulu değerlendirilir; sağlanan her kural bir bulgu olur.
 * 3. Bulgudaki maddeler kurumun tabi olduğu mevzuatlarla sınırlanır; maddesi kalmayan bulgu düşer.
 * 4. Genel durum = en kötü bulgu; bulgu yoksa `not_evaluated` ("Değerlendirilemedi").
 * 5. Kısmi değerlendirmede (`partial`) bilinmeyen parametreye bağlı kurallar `undetermined` listesine
 *    girer. Bunlardan biri daha kötü sonuç verebilecekse genel durum "Uygun" olmaz.
 */
export function evaluate(input: EngineInput): EngineOutput {
  const { operation, orgProfile } = input;

  const rules = input.rules.filter((r) => r.operationId === operation.id);
  const keys = new Set<string>();
  for (const r of rules) {
    if (keys.has(r.ruleKey)) {
      return {
        ok: false,
        error: "invalid_snapshot",
        paramErrors: [],
        message: `Aynı kural anahtarının birden fazla sürümü: ${r.ruleKey}`,
      };
    }
    keys.add(r.ruleKey);
  }

  const validated = validateParams(
    operation,
    input.params,
    new Set([
      ...Object.keys(input.partial?.uncertain ?? {}),
      ...(input.partial?.notApplicable ?? []),
    ]),
  );
  if (!validated.ok) return { ok: false, error: "invalid_params", paramErrors: validated.errors };
  const params = validated.params;

  const applicable = new Set(orgProfile.regulations);
  const ctx = { params, org: orgProfile, uncertain: input.partial?.uncertain };
  const findings: Finding[] = [];
  const excluded: ExcludedFinding[] = [];
  const undetermined: UndeterminedRule[] = [];

  for (const rule of [...rules].sort((a, b) => byString(a.ruleKey, b.ruleKey))) {
    const matched = evaluateConditionTri(rule.conditions, ctx);
    if (matched === false) continue;
    const articles = rule.articles
      .filter((a) => applicable.has(a.regulationCode))
      .sort(
        (a, b) =>
          byString(a.regulationCode, b.regulationCode) ||
          a.sortOrder - b.sortOrder ||
          byString(a.number, b.number),
      );
    if (matched === null) {
      if (articles.length > 0) {
        undetermined.push({
          ruleId: rule.id,
          ruleKey: rule.ruleKey,
          ruleVersion: rule.version,
          outcome: rule.outcome,
          control: { ...rule.control },
        });
      }
      continue;
    }
    if (articles.length === 0) {
      excluded.push({
        ruleKey: rule.ruleKey,
        ruleVersion: rule.version,
        reason: "no_applicable_articles",
      });
      continue;
    }
    findings.push(toFinding(rule, articles));
  }

  findings.sort(compareFindings);
  const worst = worstOutcome(findings.map((f) => f.outcome));
  const overallStatus: OverallStatus =
    worst === undefined ||
    (worst === "compliant" && undetermined.some((u) => u.outcome !== "compliant"))
      ? "not_evaluated"
      : worst;

  return {
    ok: true,
    result: {
      engineVersion: ENGINE_VERSION,
      operation: { id: operation.id, code: operation.code },
      params,
      overallStatus,
      findings,
      excluded,
      ...(input.partial && { undetermined }),
      ruleVersions: rules
        .map((r) => ({ id: r.id, ruleKey: r.ruleKey, version: r.version }))
        .sort((a, b) => byString(a.ruleKey, b.ruleKey)),
      contentUpdatedAt: input.contentUpdatedAt ?? null,
    },
  };
}

function toFinding(rule: RuleSnapshot, articles: RuleSnapshot["articles"]): Finding {
  return {
    ruleId: rule.id,
    ruleKey: rule.ruleKey,
    ruleVersion: rule.version,
    outcome: rule.outcome,
    priority: rule.priority,
    control: { ...rule.control },
    articles: articles.map((a) => ({ ...a })),
    mustDo: [...rule.mustDo],
    mustNotDo: [...rule.mustNotDo],
    evidenceRequired: [...rule.evidenceRequired],
  };
}
