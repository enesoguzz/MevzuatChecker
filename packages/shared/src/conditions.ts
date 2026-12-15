import { z } from "zod";
import { ORG_PROFILE_FIELDS, type ParameterDefinition } from "./parameters";

/**
 * Kural koşul dili (DECISIONS.md: json-logic yerine kendi küçük şemamız).
 *
 * Alan referansları:
 *   - `params.<anahtar>`: işlem parametresi
 *   - `org.<alan>`: kurum profili alanı (ORG_PROFILE_FIELDS)
 *
 * Örnek:
 *   { "all": [
 *       { "field": "params.source", "op": "eq", "value": "wan" },
 *       { "field": "params.mgmt_protocols", "op": "contains_any", "value": ["http", "telnet"] }
 *   ] }
 *
 * Boş `all` her zaman doğrudur (koşulsuz kural).
 */
export type Scalar = string | number | boolean;

export const FIELD_PATTERN = /^(params|org)\.[a-zA-Z][a-zA-Z0-9_]*$/;

const scalarSchema = z.union([z.string(), z.number(), z.boolean()]);
const fieldSchema = z
  .string()
  .regex(FIELD_PATTERN, "Alan `params.x` ya da `org.x` biçiminde olmalı");

export const SCALAR_OPS = ["eq", "neq"] as const;
export const LIST_OPS = ["in", "nin"] as const;
export const CONTAINS_OPS = ["contains", "not_contains"] as const;
export const CONTAINS_LIST_OPS = ["contains_any", "contains_all", "contains_none"] as const;
export const NUMBER_OPS = ["gt", "gte", "lt", "lte"] as const;
export const EXISTS_OPS = ["exists", "not_exists"] as const;

export type Comparison =
  | { field: string; op: (typeof SCALAR_OPS)[number]; value: Scalar }
  | { field: string; op: (typeof LIST_OPS)[number]; value: Scalar[] }
  | { field: string; op: (typeof CONTAINS_OPS)[number]; value: Scalar }
  | { field: string; op: (typeof CONTAINS_LIST_OPS)[number]; value: Scalar[] }
  | { field: string; op: (typeof NUMBER_OPS)[number]; value: number }
  | { field: string; op: (typeof EXISTS_OPS)[number] };

export type Condition =
  { all: Condition[] } | { any: Condition[] } | { not: Condition } | Comparison;

const comparisonSchema = z.union([
  z.strictObject({ field: fieldSchema, op: z.enum(SCALAR_OPS), value: scalarSchema }),
  z.strictObject({ field: fieldSchema, op: z.enum(LIST_OPS), value: z.array(scalarSchema).min(1) }),
  z.strictObject({ field: fieldSchema, op: z.enum(CONTAINS_OPS), value: scalarSchema }),
  z.strictObject({
    field: fieldSchema,
    op: z.enum(CONTAINS_LIST_OPS),
    value: z.array(scalarSchema).min(1),
  }),
  z.strictObject({ field: fieldSchema, op: z.enum(NUMBER_OPS), value: z.number() }),
  z.strictObject({ field: fieldSchema, op: z.enum(EXISTS_OPS) }),
]);

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(conditionSchema) }),
    z.strictObject({ any: z.array(conditionSchema).min(1) }),
    z.strictObject({ not: conditionSchema }),
    comparisonSchema,
  ]),
);

/** Koşulsuz kural için varsayılan koşul. */
export const ALWAYS: Condition = { all: [] };

export interface ConditionIssue {
  path: string;
  message: string;
}

type FieldKind = "enum" | "multi_enum" | "bool" | "number" | "text" | "multi_text";

const OPS_BY_KIND: Record<FieldKind, readonly string[]> = {
  enum: [...SCALAR_OPS, ...LIST_OPS, ...EXISTS_OPS],
  text: [...SCALAR_OPS, ...LIST_OPS, ...EXISTS_OPS],
  bool: ["eq", "neq", ...EXISTS_OPS],
  number: [...SCALAR_OPS, ...NUMBER_OPS, ...EXISTS_OPS],
  multi_enum: [...CONTAINS_OPS, ...CONTAINS_LIST_OPS, ...EXISTS_OPS],
  multi_text: [...CONTAINS_OPS, ...CONTAINS_LIST_OPS, ...EXISTS_OPS],
};

/**
 * Koşulun, işlemin parametre şemasına ve kurum profili alanlarına göre anlamlı olduğunu doğrular:
 * bilinmeyen alan, tipe uymayan operatör/değer ve seçenek listesinde olmayan değerler hata verir.
 */
export function validateCondition(
  input: unknown,
  parameters: readonly Pick<ParameterDefinition, "key" | "type" | "options">[],
): { ok: true; condition: Condition } | { ok: false; issues: ConditionIssue[] } {
  const parsed = conditionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    };
  }

  const params = new Map(parameters.map((p) => [p.key, p]));
  const issues: ConditionIssue[] = [];

  const visit = (c: Condition, path: string) => {
    if ("all" in c) return c.all.forEach((x, i) => visit(x, `${path}all.${i}.`));
    if ("any" in c) return c.any.forEach((x, i) => visit(x, `${path}any.${i}.`));
    if ("not" in c) return visit(c.not, `${path}not.`);

    const [scope, name = ""] = c.field.split(".") as [string, string];
    let kind: FieldKind;
    let allowed: Set<string> | undefined;
    if (scope === "params") {
      const p = params.get(name);
      if (!p) {
        issues.push({ path: `${path}field`, message: `Bilinmeyen parametre: ${name}` });
        return;
      }
      kind = p.type;
      if (p.type === "enum" || p.type === "multi_enum") {
        allowed = new Set(p.options.map((o) => o.value));
      }
    } else {
      const f = ORG_PROFILE_FIELDS[name as keyof typeof ORG_PROFILE_FIELDS];
      if (!f) {
        issues.push({ path: `${path}field`, message: `Bilinmeyen kurum alanı: ${name}` });
        return;
      }
      kind = f.type;
    }

    if (!OPS_BY_KIND[kind].includes(c.op)) {
      issues.push({
        path: `${path}op`,
        message: `${c.field} (${kind}) için '${c.op}' kullanılamaz`,
      });
      return;
    }
    if (!("value" in c)) return;

    const values: Scalar[] = Array.isArray(c.value) ? c.value : [c.value];
    for (const v of values) {
      const expected = kind === "bool" ? "boolean" : kind === "number" ? "number" : "string";
      if (typeof v !== expected) {
        issues.push({
          path: `${path}value`,
          message: `${c.field} için ${expected} değer bekleniyor`,
        });
      } else if (allowed && !allowed.has(String(v))) {
        issues.push({
          path: `${path}value`,
          message: `${c.field} için geçersiz seçenek: ${String(v)}`,
        });
      }
    }
  };

  visit(parsed.data, "");
  return issues.length ? { ok: false, issues } : { ok: true, condition: parsed.data };
}

/** Koşulda referans verilen tüm alanlar (sıralı, tekrarsız). */
export function conditionFields(c: Condition): string[] {
  const out = new Set<string>();
  const visit = (x: Condition) => {
    if ("all" in x) x.all.forEach(visit);
    else if ("any" in x) x.any.forEach(visit);
    else if ("not" in x) visit(x.not);
    else out.add(x.field);
  };
  visit(c);
  return [...out].sort();
}
