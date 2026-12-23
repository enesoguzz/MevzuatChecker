import { z } from "zod";
import { conditionSchema } from "./conditions";
import { outcomeSchema } from "./outcome";
import { keySchema, parameterDefinitionSchema, parameterOptionSchema } from "./parameters";
import { regulationKindSchema } from "./regulation";

/**
 * Toplu içe aktarma (CSV/JSON) şemaları. Kayıtlar doğal anahtarlarıyla (kod) eşleştirilir;
 * içe aktarılan/güncellenen her şey `draft` olarak girer.
 */
export const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
export const codeSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(CODE_PATTERN, "Kod harf/rakam ile başlamalı; yalnızca harf, rakam, _ . - içerebilir");

const optionalText = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : s))
  .nullish()
  .transform((s) => s ?? null);
const requiredText = z.string().trim().min(1);
const isoDate = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : s))
  .nullish()
  .transform((s) => s ?? null)
  .refine((s) => s === null || /^\d{4}-\d{2}-\d{2}$/.test(s), "Tarih YYYY-AA-GG olmalı");
const textList = z.array(z.string().trim().min(1)).default([]);

export const regulationImportSchema = z.object({
  code: codeSchema,
  name: requiredText,
  kind: regulationKindSchema.default("other"),
  issuer: requiredText,
  version: optionalText,
  gazetteDate: isoDate,
  effectiveDate: isoDate,
  sourceUrl: optionalText,
  license: optionalText,
  attribution: optionalText,
  sourceSha256: optionalText,
  notes: optionalText,
});

export const articleImportSchema = z.object({
  regulationCode: codeSchema,
  number: requiredText,
  sortOrder: z.number().int().default(0),
  level: z
    .number()
    .int()
    .min(1)
    .nullish()
    .transform((n) => n ?? null),
  repealed: z.boolean().default(false),
  title: requiredText,
  body: requiredText,
  summary: optionalText,
  sourceUrl: optionalText,
});

export const controlImportSchema = z.object({
  code: codeSchema,
  title: requiredText,
  description: requiredText,
  category: requiredText,
});

export const controlArticleMapImportSchema = z.object({
  controlCode: codeSchema,
  regulationCode: codeSchema,
  articleNumber: requiredText,
});

export const deviceTypeImportSchema = z.object({ code: codeSchema, name: requiredText });
export const vendorImportSchema = z.object({ code: codeSchema, name: requiredText });

export const operationImportSchema = z.object({
  code: codeSchema,
  deviceTypeCode: codeSchema,
  vendorCode: codeSchema.nullish().transform((s) => s ?? null),
  name: requiredText,
  description: optionalText,
});

export const parameterImportSchema = z
  .object({ operationCode: codeSchema })
  .and(parameterDefinitionSchema);

export const ruleImportSchema = z.object({
  ruleKey: codeSchema,
  operationCode: codeSchema,
  controlCode: codeSchema,
  conditions: conditionSchema,
  outcome: outcomeSchema,
  mustDo: textList,
  mustNotDo: textList,
  evidenceRequired: textList,
  priority: z.number().int().default(0),
  rationale: optionalText,
});

export const importBundleSchema = z.strictObject({
  regulations: z.array(regulationImportSchema).default([]),
  articles: z.array(articleImportSchema).default([]),
  controls: z.array(controlImportSchema).default([]),
  controlArticleMaps: z.array(controlArticleMapImportSchema).default([]),
  deviceTypes: z.array(deviceTypeImportSchema).default([]),
  vendors: z.array(vendorImportSchema).default([]),
  operations: z.array(operationImportSchema).default([]),
  parameters: z.array(parameterImportSchema).default([]),
  rules: z.array(ruleImportSchema).default([]),
});

export type ImportBundle = z.infer<typeof importBundleSchema>;
export type ImportEntity = keyof ImportBundle;
export const IMPORT_ENTITIES = Object.keys(importBundleSchema.shape) as ImportEntity[];

export type RegulationImport = z.infer<typeof regulationImportSchema>;
export type ArticleImport = z.infer<typeof articleImportSchema>;
export type ControlImport = z.infer<typeof controlImportSchema>;
export type ControlArticleMapImport = z.infer<typeof controlArticleMapImportSchema>;
export type OperationImport = z.infer<typeof operationImportSchema>;
export type ParameterImport = z.infer<typeof parameterImportSchema>;
export type RuleImport = z.infer<typeof ruleImportSchema>;

export interface ImportIssue {
  entity: ImportEntity;
  /** 1 tabanlı satır numarası (CSV'de başlık satırı hariç). */
  row: number;
  field?: string;
  message: string;
}

/** CSV sütunları (her varlık için ayrı dosya). Liste sütunları `|` ile ayrılır. */
export const CSV_COLUMNS: Record<ImportEntity, readonly string[]> = {
  regulations: [
    "code",
    "name",
    "kind",
    "issuer",
    "version",
    "gazetteDate",
    "effectiveDate",
    "sourceUrl",
    "license",
    "attribution",
    "sourceSha256",
    "notes",
  ],
  articles: [
    "regulationCode",
    "number",
    "sortOrder",
    "level",
    "repealed",
    "title",
    "body",
    "summary",
    "sourceUrl",
  ],
  controls: ["code", "title", "description", "category"],
  controlArticleMaps: ["controlCode", "regulationCode", "articleNumber"],
  deviceTypes: ["code", "name"],
  vendors: ["code", "name"],
  operations: ["code", "deviceTypeCode", "vendorCode", "name", "description"],
  parameters: ["operationCode", "key", "label", "type", "options", "required", "order", "helpText"],
  rules: [
    "ruleKey",
    "operationCode",
    "controlCode",
    "conditions",
    "outcome",
    "mustDo",
    "mustNotDo",
    "evidenceRequired",
    "priority",
    "rationale",
  ],
};

const splitList = (s: string | undefined) =>
  (s ?? "")
    .split("|")
    .map((x) => x.trim())
    .filter(Boolean);

function parseBool(s: string | undefined): boolean | undefined {
  const v = (s ?? "").trim().toLocaleLowerCase("tr");
  if (v === "") return undefined;
  if (["true", "1", "evet", "e", "yes"].includes(v)) return true;
  if (["false", "0", "hayır", "hayir", "h", "no"].includes(v)) return false;
  return undefined;
}

function parseIntOr(s: string | undefined): number | undefined {
  const v = (s ?? "").trim();
  return v === "" ? undefined : Number(v);
}

/**
 * CSV satırlarını (başlık → değer) içe aktarma nesnelerine çevirir. Şema doğrulaması burada değil,
 * `validateImportBundle` içinde yapılır; dönüştürülemeyen hücreler (ör. bozuk JSON) hata olarak döner.
 */
export function csvRowsToBundle(
  entity: ImportEntity,
  rows: readonly Record<string, string>[],
): { bundle: Record<string, unknown[]>; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  const out = rows.map((raw, i) => {
    const r: Record<string, string | undefined> = Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [k.trim(), v]),
    );
    switch (entity) {
      case "parameters":
        return {
          ...r,
          options: splitList(r.options).map((pair) => {
            const idx = pair.indexOf(":");
            return idx === -1
              ? { value: pair, label: pair }
              : { value: pair.slice(0, idx).trim(), label: pair.slice(idx + 1).trim() };
          }),
          required: parseBool(r.required),
          order: parseIntOr(r.order),
          helpText: r.helpText,
        };
      case "rules": {
        let conditions: unknown = { all: [] };
        if ((r.conditions ?? "").trim() !== "") {
          try {
            conditions = JSON.parse(r.conditions!);
          } catch {
            issues.push({ entity, row: i + 1, field: "conditions", message: "Geçersiz JSON" });
          }
        }
        return {
          ...r,
          conditions,
          mustDo: splitList(r.mustDo),
          mustNotDo: splitList(r.mustNotDo),
          evidenceRequired: splitList(r.evidenceRequired),
          priority: parseIntOr(r.priority),
        };
      }
      case "regulations":
        return { ...r, kind: r.kind?.trim() || undefined };
      case "articles":
        return {
          ...r,
          sortOrder: parseIntOr(r.sortOrder),
          level: parseIntOr(r.level) ?? null,
          repealed: parseBool(r.repealed),
        };
      case "operations":
        return { ...r, vendorCode: r.vendorCode?.trim() ? r.vendorCode : null };
      default:
        return r;
    }
  });
  return { bundle: { [entity]: out }, issues };
}

/** Şema + paket içi tutarlılık doğrulaması (tekrarlanan anahtarlar). DB referansları sunucuda kontrol edilir. */
export function validateImportBundle(
  input: unknown,
): { ok: true; bundle: ImportBundle } | { ok: false; issues: ImportIssue[] } {
  const parsed = importBundleSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => {
        const [entity, row, ...rest] = i.path;
        return {
          entity: (typeof entity === "string" ? entity : "regulations") as ImportEntity,
          row: typeof row === "number" ? row + 1 : 0,
          field: rest.length ? rest.join(".") : undefined,
          message: i.message,
        };
      }),
    };
  }

  const b = parsed.data;
  const issues: ImportIssue[] = [];
  const dupes = <T>(entity: ImportEntity, items: T[], key: (t: T) => string) => {
    const seen = new Map<string, number>();
    items.forEach((it, i) => {
      const k = key(it);
      const prev = seen.get(k);
      if (prev !== undefined) {
        issues.push({
          entity,
          row: i + 1,
          message: `Tekrarlanan kayıt (${k}), ilk: satır ${prev}`,
        });
      } else seen.set(k, i + 1);
    });
  };
  dupes("regulations", b.regulations, (x) => x.code);
  dupes("articles", b.articles, (x) => `${x.regulationCode}/${x.number}`);
  dupes("controls", b.controls, (x) => x.code);
  dupes("controlArticleMaps", b.controlArticleMaps, (x) =>
    [x.controlCode, x.regulationCode, x.articleNumber].join("/"),
  );
  dupes("deviceTypes", b.deviceTypes, (x) => x.code);
  dupes("vendors", b.vendors, (x) => x.code);
  dupes("operations", b.operations, (x) => x.code);
  dupes("parameters", b.parameters, (x) => `${x.operationCode}/${x.key}`);
  dupes("rules", b.rules, (x) => x.ruleKey);

  return issues.length ? { ok: false, issues } : { ok: true, bundle: b };
}

export { keySchema, parameterOptionSchema };
