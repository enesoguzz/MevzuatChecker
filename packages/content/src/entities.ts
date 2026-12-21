import { Prisma } from "@uyumkontrol/db";
import {
  articleImportSchema,
  controlImportSchema,
  deviceTypeImportSchema,
  operationImportSchema,
  parameterDefinitionSchema,
  regulationImportSchema,
  vendorImportSchema,
} from "@uyumkontrol/shared";
import { z } from "zod";
import { auditContent } from "./audit";
import { ContentError } from "./errors";
import type { Actor, ContentEntity, Db, Tx } from "./types";
import { resetReview, statusDelegate } from "./workflow";

/**
 * Global içerik varlıkları için oluşturma/güncelleme/silme. Her değişiklik audit_log'a yazılır;
 * reviewed/published içeriğin değiştirilmesi incelemeyi sıfırlar (tekrar draft).
 */

export const regulationInputSchema = regulationImportSchema;
export const articleInputSchema = articleImportSchema
  .omit({ regulationCode: true })
  .extend({ regulationId: z.string().min(1) });
export const controlInputSchema = controlImportSchema;
export const deviceTypeInputSchema = deviceTypeImportSchema;
export const vendorInputSchema = vendorImportSchema;
export const operationInputSchema = operationImportSchema
  .omit({ deviceTypeCode: true, vendorCode: true })
  .extend({ deviceTypeId: z.string().min(1), vendorId: z.string().nullish() });
export const parameterInputSchema = parameterDefinitionSchema;

export type RegulationInput = z.input<typeof regulationInputSchema>;
export type ArticleInput = z.input<typeof articleInputSchema>;
export type ControlInput = z.input<typeof controlInputSchema>;
export type DeviceTypeInput = z.input<typeof deviceTypeInputSchema>;
export type VendorInput = z.input<typeof vendorInputSchema>;
export type OperationInput = z.input<typeof operationInputSchema>;
export type ParameterInput = z.input<typeof parameterInputSchema>;

const toDate = (s: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);

function mapUniqueError(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") throw new ContentError("conflict", "Bu kod/numara zaten kullanılıyor");
    if (e.code === "P2003") {
      throw new ContentError("has_dependents", "Kayda bağlı başka kayıtlar var");
    }
  }
  throw e;
}

async function run<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await db.$transaction(fn);
  } catch (e) {
    return mapUniqueError(e);
  }
}

// ─── Mevzuat ───

export function createRegulation(db: Db, actor: Actor, input: RegulationInput) {
  const d = regulationInputSchema.parse(input);
  return run(db, async (tx) => {
    const row = await tx.regulation.create({
      data: {
        ...d,
        gazetteDate: toDate(d.gazetteDate),
        effectiveDate: toDate(d.effectiveDate),
        createdById: actor.userId,
      },
    });
    await auditContent(tx, actor, "content.create", "regulation", row.id, null, row);
    return row;
  });
}

export function updateRegulation(db: Db, actor: Actor, id: string, input: RegulationInput) {
  const d = regulationInputSchema.parse(input);
  return run(db, async (tx) => {
    const before = await tx.regulation.findUnique({ where: { id } });
    if (!before) throw new ContentError("not_found", "Mevzuat bulunamadı");
    const row = await tx.regulation.update({
      where: { id },
      data: {
        ...d,
        gazetteDate: toDate(d.gazetteDate),
        effectiveDate: toDate(d.effectiveDate),
        ...resetReview(before.status),
      },
    });
    await auditContent(tx, actor, "content.update", "regulation", id, before, row);
    return row;
  });
}

export function createArticle(db: Db, actor: Actor, input: ArticleInput) {
  const d = articleInputSchema.parse(input);
  return run(db, async (tx) => {
    const row = await tx.regulationArticle.create({ data: { ...d, createdById: actor.userId } });
    await auditContent(tx, actor, "content.create", "article", row.id, null, row);
    return row;
  });
}

export function updateArticle(db: Db, actor: Actor, id: string, input: ArticleInput) {
  const d = articleInputSchema.parse(input);
  return run(db, async (tx) => {
    const before = await tx.regulationArticle.findUnique({ where: { id } });
    if (!before) throw new ContentError("not_found", "Madde bulunamadı");
    const row = await tx.regulationArticle.update({
      where: { id },
      data: { ...d, ...resetReview(before.status) },
    });
    await auditContent(tx, actor, "content.update", "article", id, before, row);
    return row;
  });
}

// ─── Kontrol ve eşleme ───

export function createControl(db: Db, actor: Actor, input: ControlInput) {
  const d = controlInputSchema.parse(input);
  return run(db, async (tx) => {
    const row = await tx.control.create({ data: { ...d, createdById: actor.userId } });
    await auditContent(tx, actor, "content.create", "control", row.id, null, row);
    return row;
  });
}

export function updateControl(db: Db, actor: Actor, id: string, input: ControlInput) {
  const d = controlInputSchema.parse(input);
  return run(db, async (tx) => {
    const before = await tx.control.findUnique({ where: { id } });
    if (!before) throw new ContentError("not_found", "Kontrol bulunamadı");
    const row = await tx.control.update({
      where: { id },
      data: { ...d, ...resetReview(before.status) },
    });
    await auditContent(tx, actor, "content.update", "control", id, before, row);
    return row;
  });
}

/** Kontrolün madde eşlemelerini verilen listeyle değiştirir (değişiklik varsa kontrol draft olur). */
export function setControlArticles(db: Db, actor: Actor, controlId: string, articleIds: string[]) {
  const next = [...new Set(articleIds)].sort();
  return run(db, async (tx) => {
    const control = await tx.control.findUnique({
      where: { id: controlId },
      include: { articles: { select: { articleId: true } } },
    });
    if (!control) throw new ContentError("not_found", "Kontrol bulunamadı");
    const prev = control.articles.map((a) => a.articleId).sort();
    if (JSON.stringify(prev) === JSON.stringify(next)) return;

    await tx.controlArticleMap.deleteMany({ where: { controlId } });
    if (next.length) {
      await tx.controlArticleMap.createMany({
        data: next.map((articleId) => ({ controlId, articleId })),
      });
    }
    await tx.control.update({ where: { id: controlId }, data: resetReview(control.status) });
    await auditContent(tx, actor, "content.update", "controlArticleMap", controlId, prev, next);
  });
}

// ─── Cihaz tipi, üretici, işlem, parametre ───

export function createDeviceType(db: Db, actor: Actor, input: DeviceTypeInput) {
  const d = deviceTypeInputSchema.parse(input);
  return run(db, async (tx) => {
    const row = await tx.deviceType.create({ data: { ...d, createdById: actor.userId } });
    await auditContent(tx, actor, "content.create", "deviceType", row.id, null, row);
    return row;
  });
}

export function updateDeviceType(db: Db, actor: Actor, id: string, input: DeviceTypeInput) {
  const d = deviceTypeInputSchema.parse(input);
  return run(db, async (tx) => {
    const before = await tx.deviceType.findUnique({ where: { id } });
    if (!before) throw new ContentError("not_found", "Cihaz tipi bulunamadı");
    const row = await tx.deviceType.update({
      where: { id },
      data: { ...d, ...resetReview(before.status) },
    });
    await auditContent(tx, actor, "content.update", "deviceType", id, before, row);
    return row;
  });
}

export function upsertVendor(db: Db, actor: Actor, input: VendorInput) {
  const d = vendorInputSchema.parse(input);
  return run(db, async (tx) => {
    const before = await tx.vendor.findUnique({ where: { code: d.code } });
    const row = await tx.vendor.upsert({ where: { code: d.code }, create: d, update: d });
    await auditContent(
      tx,
      actor,
      before ? "content.update" : "content.create",
      "vendor",
      row.id,
      before,
      row,
    );
    return row;
  });
}

export function createOperation(db: Db, actor: Actor, input: OperationInput) {
  const d = operationInputSchema.parse(input);
  return run(db, async (tx) => {
    const row = await tx.operation.create({
      data: { ...d, vendorId: d.vendorId ?? null, createdById: actor.userId },
    });
    await auditContent(tx, actor, "content.create", "operation", row.id, null, row);
    return row;
  });
}

export function updateOperation(db: Db, actor: Actor, id: string, input: OperationInput) {
  const d = operationInputSchema.parse(input);
  return run(db, async (tx) => {
    const before = await tx.operation.findUnique({ where: { id } });
    if (!before) throw new ContentError("not_found", "İşlem bulunamadı");
    const row = await tx.operation.update({
      where: { id },
      data: { ...d, vendorId: d.vendorId ?? null, ...resetReview(before.status) },
    });
    await auditContent(tx, actor, "content.update", "operation", id, before, row);
    return row;
  });
}

/** Parametre ekle/güncelle (anahtar ile). Parametre değişikliği işlemin incelemesini sıfırlar. */
export function upsertParameter(db: Db, actor: Actor, operationId: string, input: ParameterInput) {
  const d = parameterInputSchema.parse(input);
  return run(db, async (tx) => {
    const op = await tx.operation.findUnique({ where: { id: operationId } });
    if (!op) throw new ContentError("not_found", "İşlem bulunamadı");
    const key = { operationId_key: { operationId, key: d.key } };
    const before = await tx.operationParameter.findUnique({ where: key });
    const data = {
      label: d.label,
      type: d.type,
      options: d.options,
      required: d.required,
      order: d.order,
      helpText: d.helpText ?? null,
    };
    const row = await tx.operationParameter.upsert({
      where: key,
      create: { operationId, key: d.key, ...data },
      update: data,
    });
    await tx.operation.update({ where: { id: operationId }, data: resetReview(op.status) });
    await auditContent(
      tx,
      actor,
      before ? "content.update" : "content.create",
      "parameter",
      row.id,
      before,
      row,
    );
    return row;
  });
}

export function deleteParameter(db: Db, actor: Actor, parameterId: string) {
  return run(db, async (tx) => {
    const before = await tx.operationParameter.findUnique({
      where: { id: parameterId },
      include: { operation: true },
    });
    if (!before) throw new ContentError("not_found", "Parametre bulunamadı");
    await tx.operationParameter.delete({ where: { id: parameterId } });
    await tx.operation.update({
      where: { id: before.operationId },
      data: resetReview(before.operation.status),
    });
    await auditContent(tx, actor, "content.delete", "parameter", parameterId, before, null);
  });
}

// ─── Silme ───

/**
 * Yalnızca hiç yayımlanmamış taslaklar silinebilir. Yayımlanmış içerik arşivlenir (geçmiş kontroller
 * ve denetim izi için).
 */
export function deleteDraft(db: Db, actor: Actor, entity: ContentEntity, id: string) {
  return run(db, async (tx) => {
    const d = statusDelegate(tx, entity);
    const row = await d.findUnique({ where: { id } });
    if (!row) throw new ContentError("not_found", "Kayıt bulunamadı");
    if (row.status !== "draft" || row.publishedAt) {
      throw new ContentError(
        "invalid_transition",
        "Yalnızca hiç yayımlanmamış taslaklar silinebilir; yayımlanmış içeriği arşivleyin",
      );
    }
    await (d as unknown as { delete(a: { where: { id: string } }): Promise<unknown> }).delete({
      where: { id },
    });
    await auditContent(tx, actor, "content.delete", entity, id, row, null);
  });
}
