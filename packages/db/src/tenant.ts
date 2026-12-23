import type { PrismaClient } from "./generated/prisma/client";

/**
 * Tenant kapsamlı veritabanı erişimi.
 *
 * Kurum verisine (kontroller, kanıtlar, üyelikler, profil, denetim kaydı) yalnızca bu katman üzerinden
 * erişilir. Her sorguya `orgId` koşulu eklenir, her kayda `orgId` yazılır; başka kurumun kaydı
 * okunamaz, güncellenemez, silinemez.
 *
 * - Kurum modelleri: orgId otomatik kapsamlanır.
 * - Organization: yalnızca kendi kaydı okunur/güncellenir.
 * - Global içerik (mevzuat, işlem, kural…): yalnızca okunabilir.
 * - Auth tabloları: erişilemez (Better Auth üzerinden yönetilir).
 */

export const TENANT_MODELS = [
  "ComplianceCheck",
  "Evidence",
  "ConfigScan",
  "Membership",
  "OrgProfile",
  "AuditLog",
] as const;

export const CONTENT_MODELS = [
  "Regulation",
  "RegulationArticle",
  "Control",
  "ControlArticleMap",
  "DeviceType",
  "Vendor",
  "Operation",
  "OperationParameter",
  "Rule",
] as const;

const READ_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);
const UNIQUE_WHERE_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "update",
  "delete",
  "upsert",
]);

export class TenantScopeError extends Error {
  override name = "TenantScopeError";
}

type Args = Record<string, unknown> & { where?: object; data?: unknown; create?: object };

function withOrg(data: unknown, orgId: string): Record<string, unknown> {
  const d = (data ?? {}) as Record<string, unknown>;
  if ("org" in d) {
    throw new TenantScopeError(
      "Tenant kapsamlı yazımda `org` ilişkisi kullanılamaz; orgId otomatik atanır",
    );
  }
  if (d.orgId !== undefined && d.orgId !== orgId) {
    throw new TenantScopeError("Başka bir kuruma kayıt yazılamaz");
  }
  return { ...d, orgId };
}

function scopeTenantArgs(operation: string, args: Args, orgId: string): Args {
  const a: Args = { ...args };
  switch (operation) {
    case "create":
      a.data = withOrg(a.data, orgId);
      return a;
    case "createMany":
    case "createManyAndReturn":
      a.data = Array.isArray(a.data)
        ? a.data.map((d) => withOrg(d, orgId))
        : withOrg(a.data, orgId);
      return a;
    case "upsert":
      a.where = { ...(a.where ?? {}), orgId };
      a.create = withOrg(a.create, orgId);
      if (a.update && typeof a.update === "object" && "orgId" in a.update) {
        throw new TenantScopeError("orgId güncellenemez");
      }
      return a;
    default:
      if (UNIQUE_WHERE_OPERATIONS.has(operation)) {
        a.where = { ...(a.where ?? {}), orgId };
      } else {
        a.where = { AND: [a.where ?? {}, { orgId }] };
      }
      if (
        (operation === "update" || operation === "updateMany") &&
        a.data &&
        typeof a.data === "object" &&
        "orgId" in a.data
      ) {
        throw new TenantScopeError("orgId güncellenemez");
      }
      return a;
  }
}

export function tenantDb(prisma: PrismaClient, orgId: string) {
  if (!orgId) throw new TenantScopeError("orgId gerekli");

  const client = prisma.$extends({
    name: "tenant-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const a = (args ?? {}) as Args;

          if ((TENANT_MODELS as readonly string[]).includes(model)) {
            return query(scopeTenantArgs(operation, a, orgId));
          }

          if (model === "Organization") {
            if (
              operation === "findUnique" ||
              operation === "findUniqueOrThrow" ||
              operation === "update"
            ) {
              const where = (a.where ?? {}) as Record<string, unknown>;
              const and = Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [];
              return query({ ...a, where: { id: orgId, ...where, AND: [...and, { id: orgId }] } });
            }
            if (
              operation === "findFirst" ||
              operation === "findFirstOrThrow" ||
              operation === "findMany" ||
              operation === "count"
            ) {
              return query({ ...a, where: { AND: [a.where ?? {}, { id: orgId }] } });
            }
            throw new TenantScopeError(`Organization.${operation} tenant kapsamında izinli değil`);
          }

          if ((CONTENT_MODELS as readonly string[]).includes(model)) {
            if (READ_OPERATIONS.has(operation)) return query(a);
            throw new TenantScopeError(`${model} içerik modeli tenant kapsamında salt okunurdur`);
          }

          throw new TenantScopeError(`${model} modeline tenant kapsamından erişilemez`);
        },
      },
    },
  });

  // Prisma tipleri orgId'yi zorunlu tutar; çağıran `db.orgId` verir, katman eşleştiğini doğrular.
  return Object.assign(client, { orgId });
}

export type TenantDb = ReturnType<typeof tenantDb>;
