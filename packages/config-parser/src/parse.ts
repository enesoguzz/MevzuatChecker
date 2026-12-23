import { parseCisco } from "./cisco";
import { parseFortios } from "./fortios";
import type {
  ConfigFact,
  ConfigQuestion,
  ConfigVendor,
  FactValue,
  ParsedConfig,
  UnknownReason,
} from "./types";
import { INTERFACE_ZONES, VLAN_PURPOSES } from "./types";

/** Aynı metinden farklı sonuç üretebilecek her okuyucu değişikliğinde artırılır; kayıtta saklanır. */
export const PARSER_VERSION = "1.0.1";

export function parseConfig(text: string, vendor: ConfigVendor): ParsedConfig {
  const base = { parserVersion: PARSER_VERSION, vendor, lineCount: text.split("\n").length };
  if (vendor === "cisco_ios") {
    const p = parseCisco(text);
    return {
      ...base,
      hostname: p.hostname,
      osVersion: p.osVersion,
      facts: finish(p.facts),
      questions: questions(p.facts, (name) => ({
        detail: p.vlanNames.get(name) ?? null,
        suggested: null,
      })),
      skipped: p.skipped,
      ignoredSections: summarize(
        p.ignored
          .filter((b) => !/^(Building|Current) configuration/i.test(b.text))
          .map((b) => ({ name: ciscoSection(b.text), line: b.n })),
      ),
    };
  }
  const p = parseFortios(text);
  return {
    ...base,
    hostname: p.hostname,
    osVersion: p.osVersion,
    facts: finish(p.facts),
    questions: questions(
      p.facts,
      (name) => p.interfaces.get(name) ?? { detail: null, suggested: null },
    ),
    skipped: p.skipped,
    ignoredSections: summarize(p.ignored.map((c) => ({ name: c.name, line: c.line }))),
  };
}

const finish = (facts: ConfigFact[]) =>
  facts.map((f) => ({ ...f, lines: [...new Set(f.lines)].sort((a, b) => a - b) }));

/** Komutun yalnızca ilk iki sözcüğü: değerler (ad, adres) bölüm listesine girmez. */
function ciscoSection(text: string): string {
  if (/^username /i.test(text)) return "username";
  return text
    .replace(/^no /i, "")
    .split(/\s+/)
    .slice(0, 2)
    .filter((w, i) => i === 0 || /^[a-z][a-z-]*$/.test(w))
    .join(" ");
}

function summarize(items: { name: string; line: number }[]) {
  const map = new Map<string, { name: string; count: number; line: number }>();
  for (const i of items) {
    const s = map.get(i.name);
    if (s) s.count += 1;
    else map.set(i.name, { ...i, count: 1 });
  }
  return [...map.values()];
}

function questions(
  facts: ConfigFact[],
  describe: (name: string) => { detail: string | null; suggested: string | null },
): ConfigQuestion[] {
  const map = new Map<string, ConfigQuestion>();
  for (const id of facts.flatMap((f) => f.questions.flatMap((q) => q.questionIds))) {
    const known = map.get(id);
    if (known) {
      known.usedBy += 1;
      continue;
    }
    const name = id.slice(id.indexOf(":") + 1);
    const kind = id.startsWith("vlan:") ? "vlan" : "interface";
    map.set(id, { id, kind, name, ...describe(name), usedBy: 1 });
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
}

export type Answers = Record<string, string>;

/** Yalnızca bilinen sorular ve geçerli seçenekler; boş bırakılanlar atılır. */
export function cleanAnswers(list: ConfigQuestion[], raw: Record<string, unknown>): Answers {
  const out: Answers = {};
  for (const q of list) {
    const allowed: readonly string[] = q.kind === "vlan" ? VLAN_PURPOSES : INTERFACE_ZONES;
    const v = Object.hasOwn(raw, q.id) ? raw[q.id] : undefined;
    if (typeof v === "string" && allowed.includes(v)) out[q.id] = v;
  }
  return out;
}

export interface ResolvedFact {
  params: Record<string, FactValue>;
  unknown: Record<string, { reason: UnknownReason; maybe?: string[] }>;
}

/**
 * Cevapları uygular. Birden çok arayüzlü kural, her farklı bölge birleşimi için ayrı parametre
 * kümesine açılır. Cevaplanmayan soru tahmin edilmez, belirlenemedi kalır.
 */
export function resolveFact(fact: ConfigFact, answers: Answers): ResolvedFact[] {
  let out: ResolvedFact[] = [{ params: { ...fact.params }, unknown: { ...fact.unknown } }];
  for (const q of fact.questions) {
    const values = [...new Set(q.questionIds.map((id) => answers[id] ?? null))].sort();
    out = out.flatMap((r) =>
      values.map((v) =>
        v === null
          ? { ...r, unknown: { ...r.unknown, [q.param]: { reason: "not_answered" as const } } }
          : { ...r, params: { ...r.params, [q.param]: v } },
      ),
    );
  }
  return out;
}
