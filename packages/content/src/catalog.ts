import type { Db } from "./types";
import { parseOptions } from "./parameters";

/**
 * Son kullanıcıya görünen katalog: YALNIZCA yayımlanmış içerik.
 * Bir kaydın görünmesi için zincirdeki her halka yayımlanmış olmalı
 * (ör. işlem + cihaz tipi; kural + kontrol; madde + mevzuat).
 */

const PUBLISHED = "published" as const;

export async function getPublishedCatalog(db: Db) {
  const deviceTypes = await db.deviceType.findMany({
    where: { status: PUBLISHED },
    orderBy: { name: "asc" },
    include: {
      operations: {
        where: { status: PUBLISHED },
        orderBy: { name: "asc" },
        include: {
          vendor: true,
          parameters: { orderBy: [{ order: "asc" }, { key: "asc" }] },
          _count: {
            select: { rules: { where: { status: PUBLISHED, control: { status: PUBLISHED } } } },
          },
        },
      },
    },
  });

  return deviceTypes.map((dt) => ({
    id: dt.id,
    code: dt.code,
    name: dt.name,
    operations: dt.operations.map((op) => ({
      id: op.id,
      code: op.code,
      name: op.name,
      description: op.description,
      vendor: op.vendor ? { code: op.vendor.code, name: op.vendor.name } : null,
      publishedRuleCount: op._count.rules,
      parameters: op.parameters.map((p) => ({
        key: p.key,
        label: p.label,
        type: p.type,
        required: p.required,
        helpText: p.helpText,
        options: parseOptions(p.options),
      })),
    })),
  }));
}

export type PublishedCatalog = Awaited<ReturnType<typeof getPublishedCatalog>>;

/**
 * Bir işlemin yayımlanmış kuralları; kontrol ve yayımlanmış madde/mevzuat bilgileriyle.
 * Faz 2 kural motorunun girdisi bu sorgudan üretilecek.
 */
export async function getPublishedRulesForOperation(db: Db, operationId: string) {
  return db.rule.findMany({
    where: {
      operationId,
      status: PUBLISHED,
      operation: { status: PUBLISHED, deviceType: { status: PUBLISHED } },
      control: { status: PUBLISHED },
    },
    orderBy: [{ priority: "desc" }, { ruleKey: "asc" }],
    include: {
      control: {
        include: {
          articles: {
            where: { article: { status: PUBLISHED, regulation: { status: PUBLISHED } } },
            include: { article: { include: { regulation: true } } },
          },
        },
      },
    },
  });
}
