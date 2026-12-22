import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { tenantDb } from "@uyumkontrol/db";
import { createRegulation } from "./entities";
import {
  addMember,
  createOrganization,
  getOrganization,
  removeMember,
  setMemberRole,
  slugify,
  updateOrganization,
} from "./orgs";
import { actor, resetWithAdmin, testDb, testUrl } from "./test-helpers";

describe("slugify", () => {
  it("handles Turkish characters", () => {
    expect(slugify("Örnek Şirket İletişim A.Ş.")).toBe("ornek-sirket-iletisim-a-s");
  });
});

describe.skipIf(!testUrl)("organizations (integration)", () => {
  const db = testDb();
  beforeEach(async () => {
    await resetWithAdmin(db);
    await createRegulation(db, actor, { code: "BIG", name: "TEST BIG", issuer: "TEST" });
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  it("creates an org with profile, validates regulations and unique slug", async () => {
    const { id } = await createOrganization(db, actor, {
      name: "Örnek Banka",
      slug: "ornek-banka",
      profile: { sector: "Bankacılık", regulations: ["BIG"], isCriticalInfrastructure: true },
    });
    const o = await getOrganization(db, id);
    expect(o?.profile?.regulations).toEqual(["BIG"]);
    expect(o?.profile?.isCriticalInfrastructure).toBe(true);
    await expect(
      createOrganization(db, actor, { name: "XX", slug: "ornek-banka", profile: {} }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      createOrganization(db, actor, {
        name: "YY",
        slug: "y-org",
        profile: { regulations: ["NOPE"] },
      }),
    ).rejects.toMatchObject({ code: "validation" });
    await expect(
      createOrganization(db, actor, { name: "Z", slug: "Bad Slug", profile: {} }),
    ).rejects.toThrow();

    await updateOrganization(db, actor, id, {
      name: "Örnek Banka A.Ş.",
      profile: { regulations: [] },
    });
    expect((await getOrganization(db, id))?.profile?.regulations).toEqual([]);
    const logs = await tenantDb(db, id).auditLog.findMany({ orderBy: { id: "asc" } });
    expect(logs.map((l) => l.action)).toEqual(["org.create", "org.update"]);
  });

  it("adds new and existing users as members without touching passwords", async () => {
    const a = (await createOrganization(db, actor, { name: "AA", slug: "a-org", profile: {} })).id;
    const b = (await createOrganization(db, actor, { name: "BB", slug: "b-org", profile: {} })).id;
    await expect(
      addMember(db, actor, a, {
        email: "u@example.test",
        name: "Uu",
        role: "engineer",
        password: "kisa",
      }),
    ).rejects.toMatchObject({ code: "validation" });
    const first = await addMember(db, actor, a, {
      email: "U@example.test",
      name: "Uu",
      role: "engineer",
      password: "uzun-bir-parola-123",
    });
    expect(first.createdUser).toBe(true);
    const hash = (await db.account.findFirstOrThrow({ where: { userId: first.userId } })).password;
    const second = await addMember(db, actor, b, {
      email: "u@example.test",
      name: "Uu",
      role: "auditor",
    });
    expect(second).toEqual({ userId: first.userId, createdUser: false });
    expect((await db.account.findFirstOrThrow({ where: { userId: first.userId } })).password).toBe(
      hash,
    );
    await expect(
      addMember(db, actor, a, { email: "u@example.test", name: "Uu", role: "admin" }),
    ).rejects.toMatchObject({ code: "conflict" });

    const m = (await getOrganization(db, a))!.members[0]!;
    await setMemberRole(db, actor, a, m.id, "owner");
    expect((await getOrganization(db, a))!.members[0]!.role).toBe("owner");
    // Başka kurumun üyeliği değiştirilemez.
    await expect(setMemberRole(db, actor, b, m.id, "auditor")).rejects.toMatchObject({
      code: "not_found",
    });
    await removeMember(db, actor, a, m.id);
    expect((await getOrganization(db, a))!.members).toHaveLength(0);
    expect((await getOrganization(db, b))!.members).toHaveLength(1);
  });
});
