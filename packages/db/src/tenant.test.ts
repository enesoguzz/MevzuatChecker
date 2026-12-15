import path from "node:path";
import { config } from "dotenv";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createPrismaClient } from "./client";
import { tenantDb, TenantScopeError } from "./tenant";
import { resetDatabase } from "./testing";

config({ path: path.resolve(import.meta.dirname, "../../../.env"), quiet: true });
const url = process.env.DATABASE_URL_TEST;

describe.skipIf(!url)("tenantDb (integration)", () => {
  const prisma = createPrismaClient(url);
  let orgA: string;
  let orgB: string;
  let checkA: string;
  let checkB: string;

  beforeEach(async () => {
    await resetDatabase(prisma);
    const user = await prisma.user.create({
      data: { id: "u1", name: "Test", email: "u1@example.test" },
    });
    const dt = await prisma.deviceType.create({ data: { code: "SWITCH", name: "Switch" } });
    const op = await prisma.operation.create({
      data: { code: "SW_PORT", name: "Port", deviceTypeId: dt.id },
    });
    orgA = (await prisma.organization.create({ data: { name: "A", slug: "a" } })).id;
    orgB = (await prisma.organization.create({ data: { name: "B", slug: "b" } })).id;
    const base = {
      userId: user.id,
      operationId: op.id,
      params: {},
      result: {},
      overallStatus: "compliant" as const,
      ruleVersionIds: [],
    };
    checkA = (
      await tenantDb(prisma, orgA).complianceCheck.create({ data: { ...base, orgId: orgA } })
    ).id;
    checkB = (
      await tenantDb(prisma, orgB).complianceCheck.create({ data: { ...base, orgId: orgB } })
    ).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("assigns orgId on create", async () => {
    const a = await prisma.complianceCheck.findUniqueOrThrow({ where: { id: checkA } });
    expect(a.orgId).toBe(orgA);
  });

  it("lists only the tenant's own records", async () => {
    const list = await tenantDb(prisma, orgA).complianceCheck.findMany();
    expect(list.map((c) => c.id)).toEqual([checkA]);
    expect(await tenantDb(prisma, orgB).complianceCheck.count()).toBe(1);
  });

  it("cannot read another tenant's record by id", async () => {
    const db = tenantDb(prisma, orgA);
    expect(await db.complianceCheck.findUnique({ where: { id: checkB } })).toBeNull();
    expect(await db.complianceCheck.findFirst({ where: { id: checkB } })).toBeNull();
  });

  it("cannot update or delete another tenant's record", async () => {
    const db = tenantDb(prisma, orgA);
    await expect(
      db.complianceCheck.update({ where: { id: checkB }, data: { status: "applied" } }),
    ).rejects.toThrow();
    expect(
      (await db.complianceCheck.updateMany({ where: { id: checkB }, data: { status: "applied" } }))
        .count,
    ).toBe(0);
    expect((await db.complianceCheck.deleteMany({ where: { id: checkB } })).count).toBe(0);
    const b = await prisma.complianceCheck.findUniqueOrThrow({ where: { id: checkB } });
    expect(b.status).toBe("planned");
  });

  it("refuses to write into another tenant or move records", async () => {
    const db = tenantDb(prisma, orgA);
    await expect(
      db.evidence.create({
        data: { orgId: orgB, checkId: checkB, type: "text", text: "x", createdById: "u1" },
      }),
    ).rejects.toBeInstanceOf(TenantScopeError);
    await expect(
      db.complianceCheck.update({ where: { id: checkA }, data: { orgId: orgB } }),
    ).rejects.toBeInstanceOf(TenantScopeError);
  });

  it("scopes the Organization model to the tenant itself", async () => {
    const db = tenantDb(prisma, orgA);
    expect((await db.organization.findMany()).map((o) => o.id)).toEqual([orgA]);
    expect(await db.organization.findUnique({ where: { id: orgB } })).toBeNull();
    await expect(db.organization.create({ data: { name: "X", slug: "x" } })).rejects.toBeInstanceOf(
      TenantScopeError,
    );
  });

  it("gives read-only access to global content and no access to auth tables", async () => {
    const db = tenantDb(prisma, orgA);
    expect(await db.operation.count()).toBe(1);
    await expect(db.operation.deleteMany()).rejects.toBeInstanceOf(TenantScopeError);
    await expect(db.user.findMany()).rejects.toBeInstanceOf(TenantScopeError);
  });

  it("keeps audit_log append-only", async () => {
    const db = tenantDb(prisma, orgA);
    const log = await db.auditLog.create({
      data: { orgId: db.orgId, action: "test", entityType: "x", entityId: "1" },
    });
    expect(log.orgId).toBe(orgA);
    await expect(
      prisma.auditLog.update({ where: { id: log.id }, data: { action: "changed" } }),
    ).rejects.toThrow(/append-only/);
    await expect(prisma.auditLog.delete({ where: { id: log.id } })).rejects.toThrow(/append-only/);
  });
});
