import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Prisma, tenantDb, type MembershipRole } from "@uyumkontrol/db";
import { z } from "zod";
import { ContentError } from "./errors";
import type { Actor, Db } from "./types";

/**
 * Kurum ve üyelik yönetimi (platform admini; Faz 5'teki kayıt/davet akışına kadar).
 *
 * Kurum kaydı Organization tablosuna doğrudan yazılır (henüz orgId yok); profil, üyelik ve kurum
 * denetim kaydı `tenantDb` üzerinden yazılır. Kullanıcı hesabı Better Auth tablolarındadır.
 */

export const MEMBERSHIP_ROLES = ["owner", "admin", "engineer", "auditor"] as const;

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "küçük harf, rakam ve tire");

export const orgProfileSchema = z.object({
  sector: z
    .string()
    .trim()
    .max(120)
    .transform((s) => s || null)
    .nullish()
    .transform((s) => s ?? null),
  isCriticalInfrastructure: z.boolean().default(false),
  criticalInfrastructureSector: z
    .string()
    .trim()
    .max(120)
    .transform((s) => s || null)
    .nullish()
    .transform((s) => s ?? null),
  processesPersonalData: z.boolean().default(false),
  regulations: z.array(z.string().trim().min(1)).default([]),
});
export type OrgProfileInputData = z.input<typeof orgProfileSchema>;

export const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(200),
  slug: slugSchema,
  profile: orgProfileSchema,
});

export const memberSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(2).max(200),
  role: z.enum(MEMBERSHIP_ROLES),
  /** Yalnızca yeni kullanıcı için; mevcut kullanıcının parolası değiştirilmez. */
  password: z.string().optional(),
});

/** Türkçe karakterleri sadeleştirerek ad → slug önerisi. */
export function slugify(name: string): string {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
  return name
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (c) => map[c] ?? c)
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

async function validRegulations(db: Db, codes: string[]): Promise<string[]> {
  const unique = [...new Set(codes)].sort();
  if (unique.length === 0) return unique;
  const found = await db.regulation.findMany({
    where: { code: { in: unique } },
    select: { code: true },
  });
  const known = new Set(found.map((r) => r.code));
  const missing = unique.filter((c) => !known.has(c));
  if (missing.length) {
    throw new ContentError(
      "validation",
      "Bilinmeyen mevzuat",
      missing.map((c) => ({ path: "regulations", message: c })),
    );
  }
  return unique;
}

async function auditOrg(
  db: Db,
  orgId: string,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string,
  before: unknown,
  after: unknown,
) {
  await tenantDb(db, orgId).auditLog.create({
    data: {
      orgId,
      actorUserId: actor.userId,
      action,
      entityType,
      entityId,
      before:
        before == null ? undefined : (JSON.parse(JSON.stringify(before)) as Prisma.InputJsonValue),
      after:
        after == null ? undefined : (JSON.parse(JSON.stringify(after)) as Prisma.InputJsonValue),
    },
  });
}

export async function createOrganization(
  db: Db,
  actor: Actor,
  input: z.input<typeof createOrgSchema>,
): Promise<{ id: string }> {
  const data = createOrgSchema.parse(input);
  const regulations = await validRegulations(db, data.profile.regulations);
  try {
    const org = await db.organization.create({
      data: { name: data.name, slug: data.slug },
    });
    await tenantDb(db, org.id).orgProfile.create({
      data: { orgId: org.id, ...data.profile, regulations },
    });
    await auditOrg(db, org.id, actor, "org.create", "organization", org.id, null, {
      name: data.name,
      slug: data.slug,
      profile: { ...data.profile, regulations },
    });
    return { id: org.id };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new ContentError("conflict", "Bu kısa ad kullanılıyor", [
        { path: "slug", message: "taken" },
      ]);
    }
    throw e;
  }
}

export async function updateOrganization(
  db: Db,
  actor: Actor,
  orgId: string,
  input: { name: string; profile: OrgProfileInputData },
): Promise<void> {
  const name = z.string().trim().min(2).max(200).parse(input.name);
  const profile = orgProfileSchema.parse(input.profile);
  const regulations = await validRegulations(db, profile.regulations);
  const t = tenantDb(db, orgId);
  const before = await t.orgProfile.findFirst({});
  const org = await t.organization.findFirst({});
  if (!org) throw new ContentError("not_found", "Kurum bulunamadı");
  await t.organization.update({ where: { id: orgId }, data: { name } });
  await t.orgProfile.upsert({
    where: { orgId },
    create: { orgId, ...profile, regulations },
    update: { ...profile, regulations },
  });
  await auditOrg(
    db,
    orgId,
    actor,
    "org.update",
    "organization",
    orgId,
    { name: org.name, profile: before },
    { name, profile: { ...profile, regulations } },
  );
}

/** Kullanıcıyı kuruma ekler; e-posta kayıtlı değilse geçici parolayla hesap açar. */
export async function addMember(
  db: Db,
  actor: Actor,
  orgId: string,
  input: z.input<typeof memberSchema>,
): Promise<{ userId: string; createdUser: boolean }> {
  const data = memberSchema.parse(input);
  const t = tenantDb(db, orgId);
  if (!(await t.organization.findFirst({})))
    throw new ContentError("not_found", "Kurum bulunamadı");

  let user = await db.user.findUnique({ where: { email: data.email } });
  let createdUser = false;
  if (!user) {
    const password = data.password ?? "";
    if (password.length < 12) {
      throw new ContentError("validation", "Parola en az 12 karakter olmalı", [
        { path: "password", message: "min_12" },
      ]);
    }
    const id = randomUUID();
    user = await db.user.create({
      data: {
        id,
        email: data.email,
        name: data.name,
        emailVerified: true,
        accounts: {
          create: {
            id: randomUUID(),
            accountId: id,
            providerId: "credential",
            password: await hashPassword(password),
          },
        },
      },
    });
    createdUser = true;
  }
  if (await t.membership.findFirst({ where: { userId: user.id } })) {
    throw new ContentError("conflict", "Kullanıcı zaten bu kurumda", [
      { path: "email", message: "already_member" },
    ]);
  }
  const m = await t.membership.create({ data: { orgId, userId: user.id, role: data.role } });
  await auditOrg(db, orgId, actor, "membership.add", "membership", m.id, null, {
    email: data.email,
    role: data.role,
    createdUser,
  });
  return { userId: user.id, createdUser };
}

export async function setMemberRole(
  db: Db,
  actor: Actor,
  orgId: string,
  membershipId: string,
  role: MembershipRole,
): Promise<void> {
  z.enum(MEMBERSHIP_ROLES).parse(role);
  const t = tenantDb(db, orgId);
  const m = await t.membership.findFirst({ where: { id: membershipId } });
  if (!m) throw new ContentError("not_found", "Üyelik bulunamadı");
  await t.membership.updateMany({ where: { id: membershipId }, data: { role } });
  await auditOrg(
    db,
    orgId,
    actor,
    "membership.role",
    "membership",
    m.id,
    { role: m.role },
    { role },
  );
}

export async function removeMember(
  db: Db,
  actor: Actor,
  orgId: string,
  membershipId: string,
): Promise<void> {
  const t = tenantDb(db, orgId);
  const m = await t.membership.findFirst({ where: { id: membershipId } });
  if (!m) throw new ContentError("not_found", "Üyelik bulunamadı");
  await t.membership.deleteMany({ where: { id: membershipId } });
  await auditOrg(
    db,
    orgId,
    actor,
    "membership.remove",
    "membership",
    m.id,
    { role: m.role, userId: m.userId },
    null,
  );
}

export async function listOrganizations(db: Db) {
  return db.organization.findMany({
    orderBy: { name: "asc" },
    include: {
      profile: { select: { sector: true, regulations: true } },
      _count: { select: { memberships: true, checks: true } },
    },
  });
}

/** Admin detay ekranı: kurum, profil ve üyeler (kullanıcı adı/e-postası ile). */
export async function getOrganization(db: Db, orgId: string) {
  const t = tenantDb(db, orgId);
  const org = await t.organization.findFirst({});
  if (!org) return null;
  const [profile, members] = await Promise.all([
    t.orgProfile.findFirst({}),
    t.membership.findMany({
      orderBy: { createdAt: "asc" },
      include: { user: { select: { name: true, email: true } } },
    }),
  ]);
  return { org, profile, members };
}
