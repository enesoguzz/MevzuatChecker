import type { Comparison, Condition, Scalar } from "@uyumkontrol/shared";
import type { NormalizedParams, OrgProfileInput, ParamValue } from "./types";

export interface EvaluationContext {
  params: NormalizedParams;
  org: OrgProfileInput;
  /** Kesin bilinmeyen parametreler (bkz. PartialInput.uncertain). */
  uncertain?: Record<string, true | string[]>;
}

/** `null` = eldeki bilgiyle karar verilemez (Kleene üç değerli mantığı). */
export type Tri = boolean | null;

type FieldValue = ParamValue | string | boolean | string[] | null | undefined;

function resolve(field: string, ctx: EvaluationContext): FieldValue {
  const dot = field.indexOf(".");
  const scope = field.slice(0, dot);
  const name = field.slice(dot + 1);
  if (scope === "params") return Object.hasOwn(ctx.params, name) ? ctx.params[name] : undefined;
  if (scope === "org" && Object.hasOwn(ctx.org, name)) {
    return ctx.org[name as keyof OrgProfileInput];
  }
  return undefined;
}

const isScalar = (v: FieldValue): v is Scalar =>
  typeof v === "string" || typeof v === "number" || typeof v === "boolean";

function compare(c: Comparison, v: FieldValue): boolean {
  if (c.op === "exists") return v !== undefined && v !== null;
  if (c.op === "not_exists") return v === undefined || v === null;
  // Boş (girilmemiş) değer hiçbir karşılaştırmayı sağlamaz.
  if (v === undefined || v === null) return false;

  switch (c.op) {
    case "eq":
      return isScalar(v) && v === c.value;
    case "neq":
      return isScalar(v) && v !== c.value;
    case "in":
      return isScalar(v) && c.value.includes(v);
    case "nin":
      return isScalar(v) && !c.value.includes(v);
    case "contains":
      return Array.isArray(v) && (v as Scalar[]).includes(c.value);
    case "not_contains":
      return Array.isArray(v) && !(v as Scalar[]).includes(c.value);
    case "contains_any":
      return Array.isArray(v) && c.value.some((x) => (v as Scalar[]).includes(x));
    case "contains_all":
      return Array.isArray(v) && c.value.every((x) => (v as Scalar[]).includes(x));
    case "contains_none":
      return Array.isArray(v) && !c.value.some((x) => (v as Scalar[]).includes(x));
    case "gt":
      return typeof v === "number" && v > c.value;
    case "gte":
      return typeof v === "number" && v >= c.value;
    case "lt":
      return typeof v === "number" && v < c.value;
    case "lte":
      return typeof v === "number" && v <= c.value;
  }
}

function negate(v: Tri): Tri {
  return v === null ? null : !v;
}

/** Çoklu seçimde kesin bilinenler + olası değerler üzerinden karşılaştırma. */
function compareMaybe(c: Comparison, known: string[], maybe: string[]): Tri {
  const has = (x: Scalar): Tri =>
    (known as Scalar[]).includes(x) ? true : (maybe as Scalar[]).includes(x) ? null : false;
  switch (c.op) {
    case "exists":
      return known.length > 0 ? true : null;
    case "not_exists":
      return known.length > 0 ? false : null;
    case "contains":
      return has(c.value);
    case "not_contains":
      return negate(has(c.value));
    case "contains_any":
      return or(c.value.map(has));
    case "contains_all":
      return and(c.value.map(has));
    case "contains_none":
      return negate(or(c.value.map(has)));
    default:
      return false;
  }
}

function and(values: Tri[]): Tri {
  return values.includes(false) ? false : values.includes(null) ? null : true;
}

function or(values: Tri[]): Tri {
  return values.includes(true) ? true : values.includes(null) ? null : false;
}

function compareTri(c: Comparison, ctx: EvaluationContext): Tri {
  const name = c.field.startsWith("params.") ? c.field.slice("params.".length) : null;
  if (name !== null && ctx.uncertain && Object.hasOwn(ctx.uncertain, name)) {
    const maybe = ctx.uncertain[name];
    if (!Array.isArray(maybe)) return null;
    const known = Object.hasOwn(ctx.params, name) ? ctx.params[name] : [];
    return compareMaybe(c, Array.isArray(known) ? known : [], maybe);
  }
  return compare(c, resolve(c.field, ctx));
}

/** Üç değerli değerlendirme: bilinmeyen parametreye bağlı koşul `null` döner, tahmin edilmez. */
export function evaluateConditionTri(c: Condition, ctx: EvaluationContext): Tri {
  if ("all" in c) return and(c.all.map((x) => evaluateConditionTri(x, ctx)));
  if ("any" in c) return or(c.any.map((x) => evaluateConditionTri(x, ctx)));
  if ("not" in c) return negate(evaluateConditionTri(c.not, ctx));
  return compareTri(c, ctx);
}

/** Koşulu değerlendirir. Saf ve deterministik. Boş `all` → true, `any` en az bir doğru ister. */
export function evaluateCondition(c: Condition, ctx: EvaluationContext): boolean {
  return evaluateConditionTri(c, ctx) === true;
}
