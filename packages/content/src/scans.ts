import { createHash } from "node:crypto";
import path from "node:path";
import {
  cleanAnswers,
  ConfigError,
  decodeConfig,
  detectVendor,
  maskConfig,
  parseConfig,
  resolveFact,
  type Answers,
  type ConfigFact,
  type ConfigVendor,
  type ParsedConfig,
  type ResolvedFact,
  type SkippedTarget,
  type TargetKind,
  type UnknownReason,
} from "@uyumkontrol/config-parser";
import type { Prisma, TenantDb } from "@uyumkontrol/db";
import {
  compareFindings,
  ENGINE_VERSION,
  evaluate,
  type Finding,
  type OrgProfileInput,
  type PartialInput,
  type RawParams,
  type RuleVersionRef,
  type UndeterminedRule,
} from "@uyumkontrol/rules-engine";
import {
  OUTCOME_SEVERITY,
  type OverallStatus,
  type ParameterDefinition,
} from "@uyumkontrol/shared";
import { describeParams, getOrgProfileInput, type CheckActor, type ParamDisplay } from "./checks";
import { loadEngineSnapshot, type EngineSnapshot } from "./engine-snapshot";
import { ContentError } from "./errors";
import type { Db } from "./types";

/**
 * Config taraması (kurum verisi).
 *
 * 1. `createScan`: dosya bellekte okunur, maskelenir; YALNIZCA maskeli kopya kaydedilir.
 * 2. `completeScan`: maskeli kopya yeniden okunur, kullanıcının cevaplarıyla birleştirilir ve her hedef
 *    (port, arayüz, kural, cihaz) YALNIZCA yayımlanmış kurallarla kural motorunda değerlendirilir.
 *
 * Hatalarda config içeriği asla mesaja/loga yazılmaz.
 */

export const CONFIG_MAX_BYTES = 5 * 1024 * 1024;
const LINES_PER_TARGET = 12;

export interface ScanTarget {
  kind: TargetKind;
  name: string;
  detail: string | null;
  operationCode: string;
  overallStatus: OverallStatus;
  /** `rules` sözlüğündeki kural sürüm kimlikleri. */
  findings: string[];
  undetermined: string[];
  params: ParamDisplay[];
  unknown: { key: string; label: string; reason: UnknownReason; maybe: string[] }[];
  /** Config'de yazmayan, belgelenmiş varsayılandan gelen parametrelerin etiketleri. */
  defaults: string[];
  /** Maskeli kopyadan ilgili satırlar. */
  lines: { n: number; text: string }[];
}

export interface StoredScanResult {
  schemaVersion: 1;
  parserVersion: string;
  engineVersion: string;
  overallStatus: OverallStatus;
  operations: Record<string, { name: string; deviceType: string }>;
  rules: Record<string, Finding>;
  undeterminedRules: Record<string, UndeterminedRule>;
  targets: ScanTarget[];
  /** Config'de karşılığı bulunan ama işlemi yayımlanmamış hedefler. */
  unpublished: { operationCode: string; targets: number }[];
  skipped: SkippedTarget[];
  ignoredSections: ParsedConfig["ignoredSections"];
  ruleVersions: RuleVersionRef[];
  attributions: { code: string; name: string; attribution: string }[];
  contentUpdatedAt: string | null;
  orgProfile: OrgProfileInput;
  evaluatedAt: string;
}

export interface CreateScanInput {
  fileName: string;
  data: Uint8Array;
  /** Boşsa dosyadan tanınır. */
  vendor?: ConfigVendor | null;
  reference?: string | null;
}

function invalid(field: string, message: string) {
  return new ContentError("validation", "Config geçersiz", [{ path: field, message }]);
}

function readConfig<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ConfigError) throw invalid("file", `config_${e.code}`);
    throw e;
  }
}

export async function createScan(
  db: TenantDb,
  actor: CheckActor,
  input: CreateScanInput,
): Promise<{ id: string }> {
  const fileName = path.basename(input.fileName.replaceAll("\\", "/")).trim().slice(-200);
  if (!fileName || input.data.byteLength === 0) throw invalid("file", "required");
  if (input.data.byteLength > CONFIG_MAX_BYTES) throw invalid("file", "config_too_large");
  const reference = (input.reference ?? "").trim() || null;
  if (reference && reference.length > 120) throw invalid("reference", "too_long");

  const { vendor, masked, parsed } = readConfig(() => {
    const text = decodeConfig(input.data);
    // Şifreli yedek ve desteklenmeyen platform, üretici elle seçilse de reddedilir.
    let detected: ConfigVendor | null = null;
    try {
      detected = detectVendor(text);
    } catch (e) {
      if (!(e instanceof ConfigError) || e.code !== "unknown_vendor" || !input.vendor) throw e;
    }
    const vendor = input.vendor ?? detected!;
    const masked = maskConfig(text, vendor);
    return { vendor, masked, parsed: parseConfig(masked, vendor) };
  });

  // Yönetim satırı bile bulunmayan dosya büyük olasılıkla yanlış üreticiyle okunmuştur.
  if (!parsed.facts.some((f) => f.line !== null)) throw invalid("file", "config_nothing_found");

  const scan = await db.configScan.create({
    data: {
      orgId: db.orgId,
      userId: actor.userId,
      vendor,
      fileName,
      hostname: parsed.hostname,
      osVersion: parsed.osVersion,
      reference,
      maskedConfig: masked,
      maskedSha256: createHash("sha256").update(masked).digest("hex"),
    },
  });
  await audit(db, actor, "scan.create", scan.id, { vendor, fileName, reference });
  return { id: scan.id };
}

/** Bekleyen taramanın soruları (maskeli kopyadan yeniden üretilir). */
export function scanQuestions(scan: { vendor: string; maskedConfig: string }) {
  return parseConfig(scan.maskedConfig, scan.vendor as ConfigVendor).questions;
}

export async function completeScan(
  content: Db,
  db: TenantDb,
  actor: CheckActor,
  scanId: string,
  rawAnswers: Record<string, unknown>,
  now: Date = new Date(),
): Promise<void> {
  const scan = await db.configScan.findFirst({ where: { id: scanId } });
  if (!scan) throw new ContentError("not_found", "Tarama bulunamadı");
  if (scan.status !== "pending") {
    throw new ContentError("invalid_transition", "Tarama zaten tamamlanmış");
  }
  const parsed = parseConfig(scan.maskedConfig, scan.vendor as ConfigVendor);
  const answers = cleanAnswers(parsed.questions, rawAnswers);
  const result = await evaluateScan(content, db, parsed, scan.maskedConfig, answers, now);
  const updated = await db.configScan.updateMany({
    where: { id: scanId, status: "pending" },
    data: {
      status: "completed",
      answers: json(answers),
      result: json(result),
      overallStatus: result.overallStatus,
      completedAt: now,
    },
  });
  if (updated.count !== 1) {
    throw new ContentError("invalid_transition", "Tarama zaten tamamlanmış");
  }
  await audit(db, actor, "scan.complete", scanId, {
    overallStatus: result.overallStatus,
    targets: result.targets.length,
  });
}

async function evaluateScan(
  content: Db,
  db: TenantDb,
  parsed: ParsedConfig,
  masked: string,
  answers: Answers,
  now: Date,
): Promise<StoredScanResult> {
  const orgProfile = await getOrgProfileInput(db);
  const codes = [...new Set(parsed.facts.map((f) => f.operationCode))].sort();
  const ops = await content.operation.findMany({
    where: { code: { in: codes }, status: "published", deviceType: { status: "published" } },
    select: { id: true, code: true, name: true, deviceType: { select: { name: true } } },
  });
  const snapshots = new Map<string, EngineSnapshot>();
  for (const op of ops) {
    const s = await loadEngineSnapshot(content, op.id);
    if (s) snapshots.set(op.code, s);
  }

  const lines = masked.split("\n");
  const rules: Record<string, Finding> = {};
  const undeterminedRules: Record<string, UndeterminedRule> = {};
  const targets: ScanTarget[] = [];
  const unpublished = new Map<string, number>();
  for (const fact of parsed.facts) {
    const snapshot = snapshots.get(fact.operationCode);
    if (!snapshot) {
      unpublished.set(fact.operationCode, (unpublished.get(fact.operationCode) ?? 0) + 1);
      continue;
    }
    const t = evaluateFact(fact, snapshot, orgProfile, answers);
    for (const f of t.findings) rules[f.ruleId] = f;
    for (const u of t.undetermined) undeterminedRules[u.ruleId] = u;
    targets.push({
      ...fact.target,
      operationCode: fact.operationCode,
      overallStatus: t.overallStatus,
      findings: t.findings.map((f) => f.ruleId),
      undetermined: t.undetermined.map((u) => u.ruleId),
      params: t.params,
      unknown: t.unknown,
      defaults: snapshot.operation.parameters
        .filter((p) => fact.defaults.includes(p.key))
        .map((p) => p.label),
      lines: fact.lines
        .slice(0, LINES_PER_TARGET)
        .map((n) => ({ n, text: (lines[n - 1] ?? "").trimEnd().slice(0, 300) })),
    });
  }

  const regCodes = [
    ...new Set(Object.values(rules).flatMap((f) => f.articles.map((a) => a.regulationCode))),
  ];
  const regs = await content.regulation.findMany({
    where: { code: { in: regCodes }, status: "published" },
    select: { code: true, name: true, attribution: true },
    orderBy: { code: "asc" },
  });
  const stamps = [...snapshots.values()].map((s) => s.contentUpdatedAt).filter((s) => s !== null);
  return {
    schemaVersion: 1,
    parserVersion: parsed.parserVersion,
    engineVersion: ENGINE_VERSION,
    overallStatus: combineStatuses([
      ...targets.map((t) => t.overallStatus),
      // Yayımlanmamış işlem yüzünden bakılamayan ayar varken genel durum "Uygun" olmamalı.
      ...(unpublished.size > 0 ? (["not_evaluated"] as const) : []),
    ]),
    operations: Object.fromEntries(
      ops.map((o) => [o.code, { name: o.name, deviceType: o.deviceType.name }]),
    ),
    rules,
    undeterminedRules,
    targets,
    unpublished: [...unpublished].map(([operationCode, n]) => ({ operationCode, targets: n })),
    skipped: parsed.skipped,
    ignoredSections: parsed.ignoredSections,
    ruleVersions: [...snapshots.values()]
      .flatMap((s) => s.rules.map((r) => ({ id: r.id, ruleKey: r.ruleKey, version: r.version })))
      .sort((a, b) => (a.ruleKey < b.ruleKey ? -1 : 1)),
    attributions: regs.flatMap((r) =>
      r.attribution ? [{ code: r.code, name: r.name, attribution: r.attribution }] : [],
    ),
    contentUpdatedAt: stamps.sort().at(-1) ?? null,
    orgProfile,
    evaluatedAt: now.toISOString(),
  };
}

/**
 * Birden çok değerlendirmenin genel durumu: en kötü sonuç. Hepsi "Uygun" olsa bile içlerinden biri
 * değerlendirilemediyse "Uygun" denmez.
 */
export function combineStatuses(statuses: OverallStatus[]): OverallStatus {
  let worst: OverallStatus = "not_evaluated";
  for (const s of statuses) {
    if (s === "not_evaluated") continue;
    if (worst === "not_evaluated" || OUTCOME_SEVERITY[s] > OUTCOME_SEVERITY[worst]) worst = s;
  }
  return worst === "compliant" && statuses.includes("not_evaluated") ? "not_evaluated" : worst;
}

function evaluateFact(
  fact: ConfigFact,
  snapshot: EngineSnapshot,
  orgProfile: OrgProfileInput,
  answers: Answers,
) {
  const findings = new Map<string, Finding>();
  const undetermined = new Map<string, UndeterminedRule>();
  const statuses: OverallStatus[] = [];
  const params = new Map<string, ParamDisplay>();
  const unknown = new Map<string, ScanTarget["unknown"][number]>();
  const defs = snapshot.operation.parameters;

  for (const resolved of resolveFact(fact, answers)) {
    const adapted = adaptParams(defs, resolved, fact.notApplicable);
    const out = evaluate({
      orgProfile,
      operation: snapshot.operation,
      params: adapted.params,
      partial: adapted.partial,
      rules: snapshot.rules,
      contentUpdatedAt: snapshot.contentUpdatedAt,
    });
    // adaptParams geçersiz değer üretmez; üretirse sessizce yanlış sonuç vermektense tarama durur.
    if (!out.ok) throw new Error(`Tarama parametreleri geçersiz: ${fact.operationCode}`);
    statuses.push(out.result.overallStatus);
    for (const f of out.result.findings) findings.set(f.ruleId, f);
    for (const u of out.result.undetermined ?? []) undetermined.set(u.ruleId, u);
    for (const p of describeParams(defs, out.result.params)) {
      const known = params.get(p.key);
      if (known) known.value = [...new Set([...known.value, ...p.value])];
      else if (p.value.length > 0) params.set(p.key, p);
    }
    for (const u of adapted.unknown) unknown.set(u.key, u);
  }
  for (const id of findings.keys()) undetermined.delete(id);
  return {
    findings: [...findings.values()].sort(compareFindings),
    undetermined: [...undetermined.values()],
    overallStatus: combineStatuses(statuses),
    params: [...params.values()],
    unknown: [...unknown.values()],
  };
}

/**
 * Config'den okunanları işlemin güncel parametre şemasına uydurur. İçerik ekibi parametreyi
 * değiştirmiş olabilir: karşılığı kalmayan ya da config'den okunamayan her parametre bilinmeyen sayılır.
 */
function adaptParams(
  defs: ParameterDefinition[],
  fact: ResolvedFact,
  notApplicable: string[],
): {
  params: RawParams;
  partial: PartialInput;
  unknown: ScanTarget["unknown"];
} {
  const params: RawParams = {};
  const uncertain: PartialInput["uncertain"] = {};
  const unknown: ScanTarget["unknown"] = [];
  const skip = defs.filter((d) => notApplicable.includes(d.key)).map((d) => d.key);
  for (const d of defs) {
    if (skip.includes(d.key)) continue;
    const label = (v: string) => d.options.find((o) => o.value === v)?.label ?? v;
    const allowed = (v: string) => d.options.some((o) => o.value === v);
    const value = fact.params[d.key];
    const u = fact.unknown[d.key];
    if (d.type === "multi_enum" && Array.isArray(value)) {
      params[d.key] = value.filter(allowed);
      const maybe = (u?.maybe ?? []).filter(allowed);
      if (maybe.length > 0) {
        uncertain[d.key] = maybe;
        unknown.push({
          key: d.key,
          label: d.label,
          reason: u!.reason,
          maybe: maybe.map(label),
        });
      }
      continue;
    }
    if (
      !u &&
      ((d.type === "bool" && typeof value === "boolean") ||
        (d.type === "enum" && typeof value === "string" && allowed(value)))
    ) {
      params[d.key] = value;
      continue;
    }
    uncertain[d.key] = true;
    unknown.push({ key: d.key, label: d.label, reason: u?.reason ?? "not_in_config", maybe: [] });
  }
  return { params, partial: { uncertain, notApplicable: skip }, unknown };
}

export const SCAN_PAGE_SIZE = 50;

export async function listScans(db: TenantDb, page = 1) {
  const [total, rows] = await Promise.all([
    db.configScan.count({}),
    db.configScan.findMany({
      orderBy: { createdAt: "desc" },
      skip: (Math.max(1, page) - 1) * SCAN_PAGE_SIZE,
      take: SCAN_PAGE_SIZE,
      select: {
        id: true,
        vendor: true,
        fileName: true,
        hostname: true,
        reference: true,
        status: true,
        overallStatus: true,
        createdAt: true,
        user: { select: { name: true } },
      },
    }),
  ]);
  return { total, rows };
}

export async function getScan(db: TenantDb, scanId: string) {
  const scan = await db.configScan.findFirst({
    where: { id: scanId },
    include: { user: { select: { name: true } } },
  });
  if (!scan) return null;
  const stored = scan.result as unknown as StoredScanResult | null;
  if (stored && stored.schemaVersion !== 1) {
    throw new ContentError("not_found", "Tarama sonucu okunamadı");
  }
  return { ...scan, stored };
}

async function audit(
  db: TenantDb,
  actor: CheckActor,
  action: "scan.create" | "scan.complete",
  entityId: string,
  after: unknown,
) {
  await db.auditLog.create({
    data: {
      orgId: db.orgId,
      actorUserId: actor.userId,
      action,
      entityType: "configScan",
      entityId,
      after: json(after),
    },
  });
}

function json(v: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
}
