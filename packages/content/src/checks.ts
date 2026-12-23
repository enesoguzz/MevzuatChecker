import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import type { CheckStatus, EvidenceType, OverallStatus, Prisma, TenantDb } from "@uyumkontrol/db";
import type { EngineResult, OrgProfileInput, RawParams } from "@uyumkontrol/rules-engine";
import type { ParameterDefinition } from "@uyumkontrol/shared";
import { evaluateOperation } from "./engine-snapshot";
import { ContentError } from "./errors";
import type { EvidenceStorage } from "./evidence-storage";
import type { Db } from "./types";

/**
 * Faz 3 — kontrol kayıtları (kurum verisi).
 *
 * Tüm okuma/yazma `tenantDb` üzerinden yapılır. Değerlendirme her zaman sunucuda, YALNIZCA yayımlanmış
 * içerikle yeniden yapılır; istemciden gelen sonuç kabul edilmez. Kaydedilen sonuç, o anki motor
 * çıktısının ve gösterim bilgilerinin (işlem/cihaz adı, parametre etiketleri, mevzuat atıfları)
 * değişmez anlık görüntüsüdür: içerik sonradan değişse de kayıt değişmez.
 */

export interface CheckActor {
  userId: string;
}

export interface ParamDisplay {
  key: string;
  label: string;
  /** Kullanıcının seçtiği değer(ler)in görünen karşılığı. */
  value: string[];
}

export interface StoredCheckResult {
  schemaVersion: 1;
  engine: EngineResult;
  operation: { id: string; code: string; name: string };
  deviceType: { code: string; name: string };
  params: ParamDisplay[];
  /** Sonuçta geçen mevzuatların atıf notları (ör. BİG Rehberi telif/atıf ifadesi). */
  attributions: { code: string; name: string; attribution: string }[];
  orgProfile: OrgProfileInput;
  evaluatedAt: string;
}

/** Kurum profilini motor girdisine çevirir. Profil yoksa kurum hiçbir mevzuata tabi sayılmaz. */
export async function getOrgProfileInput(db: TenantDb): Promise<OrgProfileInput> {
  const p = await db.orgProfile.findFirst({});
  return {
    sector: p?.sector ?? null,
    isCriticalInfrastructure: p?.isCriticalInfrastructure ?? false,
    processesPersonalData: p?.processesPersonalData ?? false,
    regulations: [...new Set(p?.regulations ?? [])].sort(),
  };
}

/** Parametre değerlerini görünen etiketlere çevirir (bool → Evet/Hayır, enum → seçenek etiketi). */
export function describeParams(
  parameters: Pick<ParameterDefinition, "key" | "label" | "type" | "options">[],
  normalized: Record<string, unknown>,
  boolLabels: { yes: string; no: string } = { yes: "Evet", no: "Hayır" },
): ParamDisplay[] {
  const out: ParamDisplay[] = [];
  for (const p of parameters) {
    const v = normalized[p.key];
    if (v === undefined) continue;
    const label = (x: unknown) => p.options.find((o) => o.value === x)?.label ?? String(x);
    let value: string[];
    if (p.type === "bool") value = [v === true ? boolLabels.yes : boolLabels.no];
    else if (Array.isArray(v)) value = v.map(label);
    else value = [label(v)];
    out.push({ key: p.key, label: p.label, value });
  }
  return out;
}

export interface RunCheckInput {
  operationId: string;
  params: RawParams;
}

export type RunCheckOutput =
  | { ok: true; stored: StoredCheckResult; ruleVersionIds: string[] }
  | { ok: false; error: "operation_not_found" }
  | { ok: false; error: "invalid_params"; paramErrors: { key: string; code: string }[] };

/** Yayımlanmış içerikle değerlendirir ve kaydedilecek görüntüyü üretir (yazmaz). */
export async function runCheck(
  content: Db,
  db: TenantDb,
  input: RunCheckInput,
  now: Date = new Date(),
): Promise<RunCheckOutput> {
  const orgProfile = await getOrgProfileInput(db);
  const evaluation = await evaluateOperation(content, {
    operationId: input.operationId,
    orgProfile,
    params: input.params,
  });
  if (!evaluation) return { ok: false, error: "operation_not_found" };
  const { snapshot, output } = evaluation;
  if (!output.ok) {
    return {
      ok: false,
      error: "invalid_params",
      paramErrors: output.paramErrors.map((e) => ({ key: e.key, code: e.code })),
    };
  }
  const result = output.result;
  const op = await content.operation.findUniqueOrThrow({
    where: { id: input.operationId },
    select: { deviceType: { select: { code: true, name: true } } },
  });
  const regCodes = [
    ...new Set(result.findings.flatMap((f) => f.articles.map((a) => a.regulationCode))),
  ];
  const regs = regCodes.length
    ? await content.regulation.findMany({
        where: { code: { in: regCodes }, status: "published" },
        select: { code: true, name: true, attribution: true },
        orderBy: { code: "asc" },
      })
    : [];
  return {
    ok: true,
    ruleVersionIds: result.ruleVersions.map((r) => r.id),
    stored: {
      schemaVersion: 1,
      engine: result,
      operation: {
        id: snapshot.operation.id,
        code: snapshot.operation.code,
        name: snapshot.operation.name,
      },
      deviceType: op.deviceType,
      params: describeParams(snapshot.operation.parameters, result.params),
      attributions: regs
        .filter((r): r is typeof r & { attribution: string } => !!r.attribution)
        .map((r) => ({ code: r.code, name: r.name, attribution: r.attribution })),
      orgProfile,
      evaluatedAt: now.toISOString(),
    },
  };
}

const REFERENCE_MAX = 120;

function cleanReference(ref: string | null | undefined): string | null {
  const s = (ref ?? "").trim();
  if (!s) return null;
  if (s.length > REFERENCE_MAX) {
    throw new ContentError("validation", "Referans en fazla 120 karakter olabilir", [
      { path: "reference", message: "too_long" },
    ]);
  }
  return s;
}

/** Değerlendirip kaydeder. Sonuç sunucuda yeniden hesaplanır. */
export async function saveCheck(
  content: Db,
  db: TenantDb,
  actor: CheckActor,
  input: RunCheckInput & { reference?: string | null },
): Promise<{ ok: true; id: string } | Exclude<RunCheckOutput, { ok: true }>> {
  const run = await runCheck(content, db, input);
  if (!run.ok) return run;
  const reference = cleanReference(input.reference);
  const engine = run.stored.engine;
  const check = await db.complianceCheck.create({
    data: {
      orgId: db.orgId,
      userId: actor.userId,
      operationId: input.operationId,
      params: json(engine.params),
      reference,
      result: json(run.stored),
      overallStatus: engine.overallStatus,
      ruleVersionIds: run.ruleVersionIds,
    },
  });
  await audit(db, actor, "check.create", check.id, null, {
    operation: run.stored.operation.code,
    overallStatus: engine.overallStatus,
    reference,
  });
  return { ok: true, id: check.id };
}

export function readStoredResult(value: unknown): StoredCheckResult {
  const v = value as StoredCheckResult;
  if (!v || v.schemaVersion !== 1) throw new ContentError("not_found", "Kontrol sonucu okunamadı");
  return v;
}

/** Durum değişikliği: planned → applied | cancelled. Uygulanmış/iptal kayıt geri alınamaz. */
export async function setCheckStatus(
  db: TenantDb,
  actor: CheckActor,
  checkId: string,
  to: Exclude<CheckStatus, "planned">,
  now: Date = new Date(),
): Promise<void> {
  const check = await db.complianceCheck.findFirst({ where: { id: checkId } });
  if (!check) throw new ContentError("not_found", "Kontrol bulunamadı");
  if (check.status !== "planned") {
    throw new ContentError("invalid_transition", "Yalnızca planlanan kontrolün durumu değişir");
  }
  await db.complianceCheck.updateMany({
    where: { id: checkId, status: "planned" },
    data: { status: to, appliedAt: to === "applied" ? now : null },
  });
  await audit(db, actor, "check.status", checkId, { status: check.status }, { status: to });
}

export interface EvidenceInput {
  type: Exclude<EvidenceType, "file">;
  text?: string | null;
  url?: string | null;
}

const EVIDENCE_TEXT_MAX = 5000;

export async function addEvidence(
  db: TenantDb,
  actor: CheckActor,
  checkId: string,
  input: EvidenceInput,
): Promise<{ id: string }> {
  const check = await db.complianceCheck.findFirst({
    where: { id: checkId },
    select: { id: true },
  });
  if (!check) throw new ContentError("not_found", "Kontrol bulunamadı");
  const text = (input.text ?? "").trim();
  const url = (input.url ?? "").trim();
  if (input.type === "text") {
    if (!text) throw invalid("text", "required");
    if (text.length > EVIDENCE_TEXT_MAX) throw invalid("text", "too_long");
  } else {
    if (!isHttpUrl(url)) throw invalid("url", "invalid_url");
    if (text.length > EVIDENCE_TEXT_MAX) throw invalid("text", "too_long");
  }
  const ev = await db.evidence.create({
    data: {
      orgId: db.orgId,
      checkId,
      type: input.type,
      text: text || null,
      url: input.type === "link" ? url : null,
      createdById: actor.userId,
    },
  });
  await audit(db, actor, "evidence.create", ev.id, null, { checkId, type: input.type });
  return { id: ev.id };
}

function invalid(field: string, message: string) {
  return new ContentError("validation", "Kanıt geçersiz", [{ path: field, message }]);
}

export const EVIDENCE_FILE_MAX_BYTES = 10 * 1024 * 1024;
/** İzin verilen uzantılar ve indirmede kullanılacak MIME türleri (tarayıcının bildirdiği türe güvenilmez). */
export const EVIDENCE_FILE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  log: "text/plain; charset=utf-8",
  conf: "text/plain; charset=utf-8",
  cfg: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  json: "application/json",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export interface EvidenceFileInput {
  fileName: string;
  data: Uint8Array;
  text?: string | null;
}

/** Dosya kanıtı: boyut ve uzantı kontrolü, SHA-256, depoya yazma, kayıt + denetim kaydı. */
export async function addFileEvidence(
  db: TenantDb,
  storage: EvidenceStorage,
  actor: CheckActor,
  checkId: string,
  input: EvidenceFileInput,
): Promise<{ id: string; sha256: string }> {
  const check = await db.complianceCheck.findFirst({
    where: { id: checkId },
    select: { id: true },
  });
  if (!check) throw new ContentError("not_found", "Kontrol bulunamadı");
  const fileName = path.basename(input.fileName.replaceAll("\\", "/")).trim().slice(-200);
  const ext = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase() : "";
  const contentType = EVIDENCE_FILE_TYPES[ext];
  if (!fileName || input.data.byteLength === 0) throw invalid("file", "required");
  if (input.data.byteLength > EVIDENCE_FILE_MAX_BYTES) throw invalid("file", "too_large");
  if (!contentType) throw invalid("file", "file_type");
  const text = (input.text ?? "").trim();
  if (text.length > EVIDENCE_TEXT_MAX) throw invalid("text", "too_long");

  const sha256 = createHash("sha256").update(input.data).digest("hex");
  const fileKey = `${db.orgId}/${checkId}/${randomUUID()}`;
  await storage.put(fileKey, input.data);
  const ev = await db.evidence.create({
    data: {
      orgId: db.orgId,
      checkId,
      type: "file",
      text: text || null,
      fileKey,
      fileName,
      contentType,
      fileSize: input.data.byteLength,
      sha256,
      createdById: actor.userId,
    },
  });
  await audit(db, actor, "evidence.create", ev.id, null, {
    checkId,
    type: "file",
    fileName,
    fileSize: input.data.byteLength,
    sha256,
  });
  return { id: ev.id, sha256 };
}

/** Kurum kapsamında dosyayı okur; başka kurumun kanıtı bulunamaz. */
export async function readEvidenceFile(db: TenantDb, storage: EvidenceStorage, evidenceId: string) {
  const ev = await db.evidence.findFirst({ where: { id: evidenceId, type: "file" } });
  if (!ev?.fileKey) return null;
  const data = await storage.get(ev.fileKey);
  if (!data) return null;
  return {
    data,
    fileName: ev.fileName ?? "kanit",
    contentType: ev.contentType ?? "application/octet-stream",
  };
}

function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export interface CheckListFilter {
  q?: string;
  status?: CheckStatus;
  overall?: OverallStatus;
  deviceType?: string;
  from?: Date;
  to?: Date;
}

export const CHECK_PAGE_SIZE = 50;

export async function listChecks(db: TenantDb, filter: CheckListFilter = {}, page = 1) {
  const q = filter.q?.trim();
  const where: Prisma.ComplianceCheckWhereInput = {
    ...(filter.status && { status: filter.status }),
    ...(filter.overall && { overallStatus: filter.overall }),
    ...(filter.deviceType && { operation: { deviceType: { code: filter.deviceType } } }),
    ...((filter.from || filter.to) && {
      createdAt: { ...(filter.from && { gte: filter.from }), ...(filter.to && { lt: filter.to }) },
    }),
    ...(q && {
      OR: [
        { reference: { contains: q, mode: "insensitive" } },
        { operation: { name: { contains: q, mode: "insensitive" } } },
        { operation: { code: { contains: q, mode: "insensitive" } } },
        { user: { name: { contains: q, mode: "insensitive" } } },
      ],
    }),
  };
  const [total, rows] = await Promise.all([
    db.complianceCheck.count({ where }),
    db.complianceCheck.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (Math.max(1, page) - 1) * CHECK_PAGE_SIZE,
      take: CHECK_PAGE_SIZE,
      select: {
        id: true,
        reference: true,
        overallStatus: true,
        status: true,
        createdAt: true,
        appliedAt: true,
        operation: {
          select: { code: true, name: true, deviceType: { select: { code: true, name: true } } },
        },
        user: { select: { name: true, email: true } },
        _count: { select: { evidence: true } },
      },
    }),
  ]);
  return { total, rows };
}

export async function getCheck(db: TenantDb, checkId: string) {
  const check = await db.complianceCheck.findFirst({
    where: { id: checkId },
    include: {
      user: { select: { name: true, email: true } },
      evidence: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!check) return null;
  return { ...check, stored: readStoredResult(check.result) };
}

async function audit(
  db: TenantDb,
  actor: CheckActor,
  action: "check.create" | "check.status" | "evidence.create",
  entityId: string,
  before: unknown,
  after: unknown,
) {
  await db.auditLog.create({
    data: {
      orgId: db.orgId,
      actorUserId: actor.userId,
      action,
      entityType: action.startsWith("evidence") ? "evidence" : "complianceCheck",
      entityId,
      before: before === null ? undefined : json(before),
      after: json(after),
    },
  });
}

function json(v: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
}
