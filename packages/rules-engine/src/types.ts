import type { Condition, Outcome, OverallStatus, ParameterDefinition } from "@uyumkontrol/shared";

/** Motorun değerlendirdiği kurum profili alanları (`org.<alan>`). */
export interface OrgProfileInput {
  sector: string | null;
  isCriticalInfrastructure: boolean;
  processesPersonalData: boolean;
  /** Tabi olunan mevzuat kodları (Regulation.code). */
  regulations: string[];
}

export interface OperationInput {
  id: string;
  code: string;
  name: string;
  parameters: Pick<ParameterDefinition, "key" | "type" | "options" | "required">[];
}

export type ParamValue = string | number | boolean | string[];
/** Kullanıcının girdiği ham değerler; boş isteğe bağlı parametre `undefined`/`null`/`""` olabilir. */
export type RawParams = Record<string, ParamValue | null | undefined>;
/** Doğrulanmış, normalize edilmiş değerler (boşlar atılmış, çoklu seçimler sıralı ve tekil). */
export type NormalizedParams = Record<string, ParamValue>;

export interface ArticleRef {
  id: string;
  regulationCode: string;
  regulationName: string;
  number: string;
  /** Kaynaktaki sıra; madde numaraları metin olduğu için sıralama önce buna göre yapılır. */
  sortOrder: number;
  title: string;
  sourceUrl: string | null;
}

export interface ControlRef {
  id: string;
  code: string;
  title: string;
  category: string;
}

/** Yayımlanmış (ya da admin denemesinde taslak) bir kural sürümünün değişmez görüntüsü. */
export interface RuleSnapshot {
  id: string;
  ruleKey: string;
  version: number;
  operationId: string;
  conditions: Condition;
  outcome: Outcome;
  priority: number;
  mustDo: string[];
  mustNotDo: string[];
  evidenceRequired: string[];
  control: ControlRef;
  articles: ArticleRef[];
}

export interface PartialInput {
  /**
   * Değeri kesin bilinmeyen parametreler. `true`: hiçbir şey bilinmiyor. Liste (yalnızca multi_enum):
   * `params`'taki değerler kesin var, listedekiler var olabilir, diğerleri kesin yok.
   */
  uncertain: Record<string, true | string[]>;
  /** Bu hedef için anlamsız parametreler (ör. trunk portta kullanıcı VLAN'ı): zorunlu olsa da beklenmez. */
  notApplicable: string[];
}

export interface EngineInput {
  orgProfile: OrgProfileInput;
  operation: OperationInput;
  params: RawParams;
  rules: RuleSnapshot[];
  /** Kısmi bilgiyle değerlendirme (config taraması). Verilmezse tüm zorunlu parametreler beklenir. */
  partial?: PartialInput;
  /** İçeriğin en son yayımlanma zamanı (ISO); sonuç ekranında gösterilir. Motor saat okumaz. */
  contentUpdatedAt?: string | null;
}

export interface Finding {
  ruleId: string;
  ruleKey: string;
  ruleVersion: number;
  outcome: Outcome;
  priority: number;
  control: ControlRef;
  /** Yalnızca kurumun tabi olduğu mevzuatların maddeleri. */
  articles: ArticleRef[];
  mustDo: string[];
  mustNotDo: string[];
  evidenceRequired: string[];
}

export interface RuleVersionRef {
  id: string;
  ruleKey: string;
  version: number;
}

export interface ExcludedFinding {
  ruleKey: string;
  ruleVersion: number;
  reason: "no_applicable_articles";
}

/** Koşulu eksik bilgi yüzünden ne doğru ne yanlış sayılabilen kural. */
export interface UndeterminedRule {
  ruleId: string;
  ruleKey: string;
  ruleVersion: number;
  outcome: Outcome;
  control: ControlRef;
}

export interface EngineResult {
  engineVersion: string;
  operation: { id: string; code: string };
  params: NormalizedParams;
  overallStatus: OverallStatus;
  findings: Finding[];
  /** Koşulu sağlanmasına rağmen kurumun mevzuatında maddesi olmadığı için düşen kurallar. */
  excluded: ExcludedFinding[];
  /** Yalnızca kısmi değerlendirmede bulunur. */
  undetermined?: UndeterminedRule[];
  /** Değerlendirilen tüm kural sürümleri (eşleşen ya da eşleşmeyen) — izlenebilirlik için. */
  ruleVersions: RuleVersionRef[];
  contentUpdatedAt: string | null;
}

export type ParamErrorCode = "unknown_parameter" | "required" | "invalid_type" | "invalid_option";

export interface ParamError {
  key: string;
  code: ParamErrorCode;
}

export type EngineErrorCode = "invalid_params" | "invalid_snapshot";

export type EngineOutput =
  | { ok: true; result: EngineResult }
  | { ok: false; error: EngineErrorCode; paramErrors: ParamError[]; message?: string };
