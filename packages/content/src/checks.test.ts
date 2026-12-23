import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { tenantDb } from "@uyumkontrol/db";
import { MemoryStorage } from "./evidence-storage";
import {
  addEvidence,
  addFileEvidence,
  readEvidenceFile,
  describeParams,
  getCheck,
  listChecks,
  runCheck,
  saveCheck,
  setCheckStatus,
} from "./checks";
import {
  createArticle,
  createControl,
  createDeviceType,
  createOperation,
  createRegulation,
  setControlArticles,
  upsertParameter,
} from "./entities";
import { createRule, createRuleVersion, updateRuleDraft } from "./rules";
import { actor, resetWithAdmin, testDb, testUrl } from "./test-helpers";
import type { ContentEntity } from "./types";
import { transitionStatus } from "./workflow";

describe("describeParams", () => {
  it("maps values to labels", () => {
    const params = [
      {
        key: "mode",
        label: "Mod",
        type: "enum" as const,
        options: [{ value: "access", label: "Access" }],
      },
      { key: "nac", label: "NAC", type: "bool" as const, options: [] },
      { key: "unset", label: "Boş", type: "text" as const, options: [] },
    ];
    expect(describeParams(params, { mode: "access", nac: false })).toEqual([
      { key: "mode", label: "Mod", value: ["Access"] },
      { key: "nac", label: "NAC", value: ["Hayır"] },
    ]);
  });
});

describe.skipIf(!testUrl)("compliance checks (integration)", () => {
  const db = testDb();
  const pub = async (entity: ContentEntity, id: string) => {
    await transitionStatus(db, actor, entity, id, "reviewed");
    await transitionStatus(db, actor, entity, id, "published");
  };
  let opId: string;
  let orgA: string;
  let orgB: string;
  const user = { userId: "eng-1" };

  beforeEach(async () => {
    await resetWithAdmin(db);
    await db.user.create({
      data: { id: user.userId, name: "Mühendis", email: "eng@example.test" },
    });
    const reg = await createRegulation(db, actor, {
      code: "BIG",
      name: "TEST BIG",
      issuer: "TEST",
    });
    const art = await createArticle(db, actor, {
      regulationId: reg.id,
      number: "3.1.1.7",
      title: "TEST madde",
      body: "TEST",
    });
    const ctl = await createControl(db, actor, {
      code: "CTL-A",
      title: "TEST kontrol",
      description: "TEST",
      category: "Ağ",
    });
    await setControlArticles(db, actor, ctl.id, [art.id]);
    const dt = await createDeviceType(db, actor, { code: "SWITCH", name: "Switch" });
    const op = await createOperation(db, actor, {
      code: "SW_PORT",
      name: "Port",
      deviceTypeId: dt.id,
    });
    opId = op.id;
    await upsertParameter(db, actor, op.id, {
      key: "nac",
      label: "NAC",
      type: "bool",
      required: true,
    });
    for (const [e, id] of [
      ["regulation", reg.id],
      ["article", art.id],
      ["control", ctl.id],
      ["deviceType", dt.id],
      ["operation", op.id],
    ] as const) {
      await pub(e, id);
    }
    const r = await createRule(db, actor, {
      ruleKey: "R-A",
      operationId: op.id,
      controlId: ctl.id,
      conditions: { field: "params.nac", op: "eq", value: false },
      outcome: "risky",
      mustDo: ["TEST yap"],
    });
    await pub("rule", r.id);
    orgA = (
      await db.organization.create({
        data: { name: "A", slug: "a", profile: { create: { regulations: ["BIG"] } } },
      })
    ).id;
    orgB = (await db.organization.create({ data: { name: "B", slug: "b" } })).id;
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  it("evaluates with the org profile and published content only", async () => {
    const a = await runCheck(db, tenantDb(db, orgA), { operationId: opId, params: { nac: false } });
    expect(a.ok && a.stored.engine.overallStatus).toBe("risky");
    expect(a.ok && a.stored.params).toEqual([{ key: "nac", label: "NAC", value: ["Hayır"] }]);
    expect(a.ok && a.stored.deviceType.name).toBe("Switch");
    // B kurumu BİG'e tabi değil: bulgu düşer.
    const b = await runCheck(db, tenantDb(db, orgB), { operationId: opId, params: { nac: false } });
    expect(b.ok && b.stored.engine.overallStatus).toBe("not_evaluated");
    const bad = await runCheck(db, tenantDb(db, orgA), { operationId: opId, params: {} });
    expect(bad).toMatchObject({ ok: false, error: "invalid_params" });
  });

  it("saves a frozen snapshot that does not change when rules change", async () => {
    const t = tenantDb(db, orgA);
    const saved = await saveCheck(db, t, user, {
      operationId: opId,
      params: { nac: false },
      reference: "  CHG-1 ",
    });
    if (!saved.ok) throw new Error("save failed");
    const v2 = await createRuleVersion(db, actor, "R-A");
    await updateRuleDraft(db, actor, v2.id, {
      operationId: opId,
      controlId: (await db.control.findFirstOrThrow()).id,
      conditions: { field: "params.nac", op: "eq", value: false },
      outcome: "non_compliant",
    });
    await pub("rule", v2.id);
    const check = await getCheck(t, saved.id);
    expect(check?.reference).toBe("CHG-1");
    expect(check?.overallStatus).toBe("risky");
    expect(check?.stored.engine.findings[0]?.mustDo).toEqual(["TEST yap"]);
    expect(check?.ruleVersionIds).toHaveLength(1);
    // Başka kurum göremez.
    expect(await getCheck(tenantDb(db, orgB), saved.id)).toBeNull();
    const logs = await t.auditLog.findMany({ where: { entityId: saved.id } });
    expect(logs.map((l) => l.action)).toEqual(["check.create"]);
  });

  it("marks applied once, validates evidence and filters history", async () => {
    const t = tenantDb(db, orgA);
    const s1 = await saveCheck(db, t, user, {
      operationId: opId,
      params: { nac: false },
      reference: "CHG-A",
    });
    const s2 = await saveCheck(db, t, user, { operationId: opId, params: { nac: true } });
    if (!s1.ok || !s2.ok) throw new Error("save failed");

    await setCheckStatus(t, user, s1.id, "applied", new Date("2026-12-20T10:00:00Z"));
    await expect(setCheckStatus(t, user, s1.id, "cancelled")).rejects.toMatchObject({
      code: "invalid_transition",
    });
    await expect(setCheckStatus(tenantDb(db, orgB), user, s2.id, "applied")).rejects.toMatchObject({
      code: "not_found",
    });

    await addEvidence(t, user, s1.id, { type: "text", text: "çıktı eklendi" });
    await addEvidence(t, user, s1.id, { type: "link", url: "https://example.com/t/1" });
    await expect(addEvidence(t, user, s1.id, { type: "text", text: " " })).rejects.toMatchObject({
      code: "validation",
    });
    await expect(
      addEvidence(t, user, s1.id, { type: "link", url: "javascript:alert(1)" }),
    ).rejects.toMatchObject({ code: "validation" });
    await expect(
      addEvidence(tenantDb(db, orgB), user, s1.id, { type: "text", text: "x" }),
    ).rejects.toMatchObject({ code: "not_found" });

    expect((await listChecks(t)).total).toBe(2);
    expect((await listChecks(t, { status: "applied" })).rows.map((r) => r.id)).toEqual([s1.id]);
    expect((await listChecks(t, { overall: "not_evaluated" })).rows.map((r) => r.id)).toEqual([
      s2.id,
    ]);
    expect((await listChecks(t, { q: "chg-a" })).rows[0]?._count.evidence).toBe(2);
    expect((await listChecks(t, { deviceType: "FIREWALL" })).total).toBe(0);
    expect((await listChecks(tenantDb(db, orgB))).total).toBe(0);
  });

  it("stores file evidence with hash, enforces type/size and tenant scope", async () => {
    const t = tenantDb(db, orgA);
    const storage = new MemoryStorage();
    const saved = await saveCheck(db, t, user, { operationId: opId, params: { nac: true } });
    if (!saved.ok) throw new Error("save failed");
    const data = new TextEncoder().encode("interface Gi1/0/14\n dot1x pae authenticator\n");
    const ev = await addFileEvidence(t, storage, user, saved.id, {
      fileName: "C:\\fakepath\\show-run.txt",
      data,
      text: "port çıktısı",
    });
    expect(ev.sha256).toMatch(/^[a-f0-9]{64}$/);
    const read = await readEvidenceFile(t, storage, ev.id);
    expect(read?.fileName).toBe("show-run.txt");
    expect(read?.contentType).toBe("text/plain; charset=utf-8");
    expect(new TextDecoder().decode(read?.data)).toContain("dot1x");
    expect(await readEvidenceFile(tenantDb(db, orgB), storage, ev.id)).toBeNull();
    const [key] = [...storage.files.keys()];
    expect(key?.startsWith(`${orgA}/${saved.id}/`)).toBe(true);

    await expect(
      addFileEvidence(t, storage, user, saved.id, { fileName: "x.exe", data }),
    ).rejects.toMatchObject({ code: "validation" });
    await expect(
      addFileEvidence(t, storage, user, saved.id, {
        fileName: "big.pdf",
        data: new Uint8Array(10 * 1024 * 1024 + 1),
      }),
    ).rejects.toMatchObject({ code: "validation" });
    await expect(
      addFileEvidence(t, storage, user, saved.id, { fileName: "bos.txt", data: new Uint8Array() }),
    ).rejects.toMatchObject({ code: "validation" });
    await expect(
      addFileEvidence(tenantDb(db, orgB), storage, user, saved.id, { fileName: "a.txt", data }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(storage.files.size).toBe(1);
  });
});
