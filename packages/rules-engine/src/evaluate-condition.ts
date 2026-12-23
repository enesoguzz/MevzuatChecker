import type { Comparison, Condition, Scalar } from "@uyumkontrol/shared";
import type { NormalizedParams, OrgProfileInput, ParamValue } from "./types";

export interface EvaluationContext {
  params: NormalizedParams;
  org: OrgProfileInput;
}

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

/** Koşulu değerlendirir. Saf ve deterministik. Boş `all` → true, `any` en az bir doğru ister. */
export function evaluateCondition(c: Condition, ctx: EvaluationContext): boolean {
  if ("all" in c) return c.all.every((x) => evaluateCondition(x, ctx));
  if ("any" in c) return c.any.some((x) => evaluateCondition(x, ctx));
  if ("not" in c) return !evaluateCondition(c.not, ctx);
  return compare(c, resolve(c.field, ctx));
}
