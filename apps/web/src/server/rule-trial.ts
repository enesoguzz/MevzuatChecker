import type { OrgProfileInput, RawParams } from "@uyumkontrol/rules-engine";
import type { ParameterDefinition } from "@uyumkontrol/shared";

/**
 * Admin "Kural deneme" ekranı GET formuyla çalışır (paylaşılabilir URL, istemci JS'i yok).
 * Bu modül arama parametrelerini motor girdisine çevirir. Tip dönüşümü burada yapılır;
 * geçersiz değerler olduğu gibi bırakılır ki motorun parametre doğrulaması raporlasın.
 */

export type SearchParams = Record<string, string | string[] | undefined>;

export const PARAM_PREFIX = "p_";

const first = (v: string | string[] | undefined): string =>
  (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
const all = (v: string | string[] | undefined): string[] =>
  (Array.isArray(v) ? v : v === undefined ? [] : [v]).map((s) => s.trim()).filter(Boolean);

export function parseTrialParams(
  parameters: Pick<ParameterDefinition, "key" | "type">[],
  sp: SearchParams,
): RawParams {
  const raw: RawParams = {};
  for (const p of parameters) {
    const v = sp[PARAM_PREFIX + p.key];
    switch (p.type) {
      case "multi_enum": {
        const list = all(v);
        if (list.length > 0) raw[p.key] = list;
        break;
      }
      case "bool": {
        const s = first(v);
        if (s === "true") raw[p.key] = true;
        else if (s === "false") raw[p.key] = false;
        else if (s !== "") raw[p.key] = s;
        break;
      }
      case "number": {
        const s = first(v);
        if (s === "") break;
        const n = Number(s);
        raw[p.key] = Number.isFinite(n) ? n : s;
        break;
      }
      default: {
        const s = first(v);
        if (s !== "") raw[p.key] = s;
      }
    }
  }
  return raw;
}

export function parseTrialOrg(sp: SearchParams): OrgProfileInput {
  return {
    sector: first(sp.sector) || null,
    isCriticalInfrastructure: first(sp.critical) === "on",
    processesPersonalData: first(sp.personal) === "on",
    regulations: [...new Set(all(sp.reg))].sort(),
  };
}
