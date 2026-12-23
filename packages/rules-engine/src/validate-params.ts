import type { NormalizedParams, OperationInput, ParamError, RawParams } from "./types";

const isEmpty = (v: unknown) => v === undefined || v === null || v === "";

/**
 * Parametre değerlerini işlemin şemasına göre doğrular ve normalize eder:
 * boş isteğe bağlı değerler atılır, çoklu seçimler tekilleştirilip sıralanır, metin kırpılır.
 */
export function validateParams(
  operation: OperationInput,
  raw: RawParams,
  /** Zorunlu olsa da eksik kalabilen anahtarlar (kısmi değerlendirme). */
  optionalKeys: ReadonlySet<string> = new Set(),
): { ok: true; params: NormalizedParams } | { ok: false; errors: ParamError[] } {
  const errors: ParamError[] = [];
  const out: NormalizedParams = {};
  const defs = new Map(operation.parameters.map((p) => [p.key, p]));

  for (const key of Object.keys(raw).sort()) {
    if (!defs.has(key) && !isEmpty(raw[key])) errors.push({ key, code: "unknown_parameter" });
  }

  for (const def of [...operation.parameters].sort((a, b) => (a.key < b.key ? -1 : 1))) {
    const v = raw[def.key];
    if (isEmpty(v)) {
      if (def.required && !optionalKeys.has(def.key)) {
        errors.push({ key: def.key, code: "required" });
      }
      continue;
    }
    const allowed = new Set(def.options.map((o) => o.value));
    switch (def.type) {
      case "enum":
        if (typeof v !== "string") errors.push({ key: def.key, code: "invalid_type" });
        else if (!allowed.has(v)) errors.push({ key: def.key, code: "invalid_option" });
        else out[def.key] = v;
        break;
      case "multi_enum":
        if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) {
          errors.push({ key: def.key, code: "invalid_type" });
        } else if (v.some((x) => !allowed.has(x))) {
          errors.push({ key: def.key, code: "invalid_option" });
        } else {
          out[def.key] = [...new Set(v)].sort();
        }
        break;
      case "bool":
        if (typeof v !== "boolean") errors.push({ key: def.key, code: "invalid_type" });
        else out[def.key] = v;
        break;
      case "number":
        if (typeof v !== "number" || !Number.isFinite(v)) {
          errors.push({ key: def.key, code: "invalid_type" });
        } else out[def.key] = v;
        break;
      case "text":
        if (typeof v !== "string") errors.push({ key: def.key, code: "invalid_type" });
        else if (v.trim() === "") {
          if (def.required) errors.push({ key: def.key, code: "required" });
        } else out[def.key] = v.trim();
        break;
    }
  }

  return errors.length ? { ok: false, errors } : { ok: true, params: out };
}
