import { canTransition, validateCondition, type ContentStatus } from "@uyumkontrol/shared";
import { auditContent } from "./audit";
import { ContentError } from "./errors";
import { loadParameterDefinitions } from "./parameters";
import type { Actor, ContentEntity, Db, Tx } from "./types";

interface StatusRow {
  id: string;
  status: ContentStatus;
  publishedAt: Date | null;
}
interface StatusDelegate {
  findUnique(args: { where: { id: string } }): Promise<StatusRow | null>;
  update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<StatusRow>;
}

export function statusDelegate(tx: Tx, entity: ContentEntity): StatusDelegate {
  const map = {
    regulation: tx.regulation,
    article: tx.regulationArticle,
    control: tx.control,
    deviceType: tx.deviceType,
    operation: tx.operation,
    rule: tx.rule,
  } as const;
  return map[entity] as unknown as StatusDelegate;
}

/**
 * İçerik değiştiğinde inceleme sıfırlanır: reviewed/published/archived içerik tekrar draft olur
 * (yalnızca kurallar hariç — yayımlanmış kural sürümleri değişmez, yeni sürüm açılır).
 */
export function resetReview(status: ContentStatus): Record<string, unknown> {
  return status === "draft" ? {} : { status: "draft", reviewedById: null, reviewedAt: null };
}

/** İnceleme akışı geçişi: draft → reviewed → published → archived (→ draft). */
export async function transitionStatus(
  db: Db,
  actor: Actor,
  entity: ContentEntity,
  id: string,
  to: ContentStatus,
): Promise<void> {
  await db.$transaction(async (tx) => {
    const d = statusDelegate(tx, entity);
    const row = await d.findUnique({ where: { id } });
    if (!row) throw new ContentError("not_found", "Kayıt bulunamadı");
    if (!canTransition(row.status, to)) {
      throw new ContentError("invalid_transition", `${row.status} → ${to} geçişi yapılamaz`);
    }

    if (entity === "rule") await guardRuleTransition(tx, id, to);
    if (entity === "operation" && to === "published") await guardOperationPublish(tx, id);
    if (to === "published") await guardNoPlaceholder(tx, entity, row);

    const now = new Date();
    const data: Record<string, unknown> = { status: to };
    if (to === "reviewed") Object.assign(data, { reviewedById: actor.userId, reviewedAt: now });
    if (to === "published") Object.assign(data, { publishedById: actor.userId, publishedAt: now });
    if (to === "draft") Object.assign(data, { reviewedById: null, reviewedAt: null });

    await d.update({ where: { id }, data });
    await auditContent(
      tx,
      actor,
      "content.status",
      entity,
      id,
      { status: row.status },
      { status: to },
    );
  });
}

async function guardRuleTransition(tx: Tx, id: string, to: ContentStatus) {
  const rule = await tx.rule.findUniqueOrThrow({
    where: { id },
    include: { operation: true, control: true },
  });

  if (to === "draft" && rule.status === "archived") {
    throw new ContentError(
      "invalid_transition",
      "Arşivlenmiş kural sürümü geri alınamaz; yeni sürüm oluşturun",
    );
  }
  if (to !== "published") return;

  if (rule.operation.status !== "published" || rule.control.status !== "published") {
    throw new ContentError(
      "dependency_not_published",
      "Kural yayımlanmadan önce işlem ve kontrol yayımlanmış olmalı",
    );
  }
  const params = await loadParameterDefinitions(tx, rule.operationId);
  const v = validateCondition(rule.conditions, params);
  if (!v.ok) {
    throw new ContentError(
      "invalid_conditions",
      "Kural koşulu işlem parametreleriyle uyumsuz",
      v.issues,
    );
  }
  // Aynı anahtarın önceki yayımlanmış sürümü arşivlenir.
  const previous = await tx.rule.findFirst({
    where: { ruleKey: rule.ruleKey, status: "published", id: { not: id } },
  });
  if (previous) {
    await tx.rule.update({ where: { id: previous.id }, data: { status: "archived" } });
  }
}

async function guardOperationPublish(tx: Tx, operationId: string) {
  const op = await tx.operation.findUniqueOrThrow({
    where: { id: operationId },
    include: { deviceType: { select: { status: true } } },
  });
  if (op.deviceType.status !== "published") {
    throw new ContentError(
      "dependency_not_published",
      "İşlem yayımlanmadan önce cihaz tipi yayımlanmış olmalı",
    );
  }
  const params = await loadParameterDefinitions(tx, operationId);
  const rules = await tx.rule.findMany({
    where: { operationId, status: { not: "archived" } },
    select: { ruleKey: true, version: true, conditions: true },
  });
  const broken = rules.filter((r) => !validateCondition(r.conditions, params).ok);
  if (broken.length) {
    throw new ContentError(
      "invalid_conditions",
      `Parametrelerle uyumsuz kurallar var: ${broken.map((r) => `${r.ruleKey} v${r.version}`).join(", ")}`,
    );
  }
}

export const PLACEHOLDER_MARKER = "PLACEHOLDER";

/** Son kullanıcıya görünen metin alanları: yayımlanırken PLACEHOLDER içeremezler. */
const PUBLIC_TEXT_FIELDS: Record<ContentEntity, readonly string[]> = {
  regulation: ["name", "issuer", "attribution"],
  article: ["number", "title", "body", "summary"],
  control: ["title", "description", "category"],
  deviceType: ["name"],
  operation: ["name", "description"],
  rule: ["mustDo", "mustNotDo", "evidenceRequired", "rationale"],
};

const hasMarker = (v: unknown): boolean =>
  typeof v === "string"
    ? v.includes(PLACEHOLDER_MARKER)
    : Array.isArray(v)
      ? v.some(hasMarker)
      : v !== null && typeof v === "object"
        ? Object.values(v).some(hasMarker)
        : false;

/** Kaydın PLACEHOLDER içeren, son kullanıcıya görünen alanlarının adları. */
export function placeholderFields(entity: ContentEntity, row: object): string[] {
  const r = row as Record<string, unknown>;
  return PUBLIC_TEXT_FIELDS[entity].filter((f) => hasMarker(r[f]));
}

/**
 * Bilinmeyen içerik (PLACEHOLDER) yayımlanamaz: alan uzmanı doldurana kadar taslakta kalır.
 * İşlemlerde parametre etiketleri, açıklamaları ve seçenekleri de denetlenir.
 */
async function guardNoPlaceholder(tx: Tx, entity: ContentEntity, row: object) {
  const fields = placeholderFields(entity, row);
  if (entity === "operation") {
    const params = await tx.operationParameter.findMany({
      where: { operationId: (row as { id: string }).id },
      select: { key: true, label: true, helpText: true, options: true },
    });
    for (const p of params) {
      if (hasMarker([p.label, p.helpText, p.options])) fields.push(`parameters.${p.key}`);
    }
  }
  if (fields.length) {
    throw new ContentError(
      "placeholder_content",
      "PLACEHOLDER içeren içerik yayımlanamaz",
      fields.map((f) => ({ path: f, message: PLACEHOLDER_MARKER })),
    );
  }
}

/**
 * Bir mevzuatın maddelerini toplu olarak bir sonraki duruma taşır: draft → reviewed ya da
 * reviewed → published. Her madde için ayrı denetim kaydı yazılır. Görünen alanlarında PLACEHOLDER
 * geçen maddeler yayımlanmaz (atlanır) — bilinmeyen içerik taslakta kalır.
 */
export async function bulkTransitionArticles(
  db: Db,
  actor: Actor,
  regulationId: string,
  to: "reviewed" | "published",
): Promise<{ updated: number; skippedPlaceholder: number }> {
  const from: ContentStatus = to === "reviewed" ? "draft" : "reviewed";
  return db.$transaction(
    async (tx) => {
      const reg = await tx.regulation.findUnique({ where: { id: regulationId } });
      if (!reg) throw new ContentError("not_found", "Mevzuat bulunamadı");
      const rows = await tx.regulationArticle.findMany({
        where: { regulationId, status: from },
        select: { id: true, number: true, title: true, body: true, summary: true },
      });
      const isPlaceholder = (r: object) => placeholderFields("article", r).length > 0;
      const eligible = to === "published" ? rows.filter((r) => !isPlaceholder(r)) : rows;
      const now = new Date();
      const data =
        to === "reviewed"
          ? { status: to, reviewedById: actor.userId, reviewedAt: now }
          : { status: to, publishedById: actor.userId, publishedAt: now };
      const ids = eligible.map((r) => r.id);
      await tx.regulationArticle.updateMany({ where: { id: { in: ids } }, data });
      for (const id of ids) {
        await auditContent(
          tx,
          actor,
          "content.status",
          "article",
          id,
          { status: from },
          { status: to },
          { bulk: true, regulationId },
        );
      }
      return { updated: ids.length, skippedPlaceholder: rows.length - eligible.length };
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}
