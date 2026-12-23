import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getPublishedCatalog, getPublishedRulesForOperation } from "./catalog";
import {
  createArticle,
  createControl,
  createDeviceType,
  createOperation,
  createRegulation,
  deleteDraft,
  setControlArticles,
  updateOperation,
  upsertParameter,
} from "./entities";
import { ContentError } from "./errors";
import { createRule, createRuleVersion, updateRuleDraft } from "./rules";
import { actor, resetWithAdmin, testDb, testUrl } from "./test-helpers";
import type { ContentEntity } from "./types";
import { bulkTransitionArticles, transitionStatus } from "./workflow";

describe.skipIf(!testUrl)("content workflow (integration)", () => {
  const db = testDb();
  const pub = async (entity: ContentEntity, id: string) => {
    await transitionStatus(db, actor, entity, id, "reviewed");
    await transitionStatus(db, actor, entity, id, "published");
  };

  let opId: string;
  let controlId: string;
  let articleId: string;

  beforeEach(async () => {
    await resetWithAdmin(db);
    const reg = await createRegulation(db, actor, {
      code: "BIG",
      name: "TEST",
      issuer: "TEST",
    });
    articleId = (
      await createArticle(db, actor, {
        regulationId: reg.id,
        number: "TEST-1",
        title: "TEST",
        body: "TEST",
      })
    ).id;
    controlId = (
      await createControl(db, actor, {
        code: "CTL-1",
        title: "Şifreli yönetim",
        description: "d",
        category: "erişim",
      })
    ).id;
    await setControlArticles(db, actor, controlId, [articleId]);
    const dt = await createDeviceType(db, actor, { code: "FIREWALL", name: "Firewall" });
    opId = (
      await createOperation(db, actor, {
        code: "FW_MGMT",
        name: "Yönetim erişimi",
        deviceTypeId: dt.id,
      })
    ).id;
    await upsertParameter(db, actor, opId, {
      key: "source",
      label: "Kaynak",
      type: "enum",
      options: [
        { value: "internal", label: "İç ağ" },
        { value: "wan", label: "WAN" },
      ],
    });
    for (const [e, id] of [
      ["regulation", reg.id],
      ["article", articleId],
      ["control", controlId],
      ["deviceType", dt.id],
    ] as const) {
      await pub(e, id);
    }
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  const ruleInput = (value = "wan") => ({
    operationId: opId,
    controlId,
    conditions: { field: "params.source", op: "eq", value },
    outcome: "risky" as const,
    mustDo: ["TEST"],
  });

  it("new content starts as draft and draft content is not in the catalog", async () => {
    expect(await getPublishedCatalog(db)).toEqual([
      expect.objectContaining({ code: "FIREWALL", operations: [] }),
    ]);
  });

  it("does not allow publishing without review", async () => {
    await expect(transitionStatus(db, actor, "operation", opId, "published")).rejects.toMatchObject(
      {
        code: "invalid_transition",
      },
    );
  });

  it("publishes an operation and rule; only published content is visible", async () => {
    const rule = await createRule(db, actor, { ruleKey: "R-1", ...ruleInput() });
    await pub("operation", opId);
    let catalog = await getPublishedCatalog(db);
    expect(catalog[0]?.operations[0]).toMatchObject({ code: "FW_MGMT", publishedRuleCount: 0 });

    await pub("rule", rule.id);
    catalog = await getPublishedCatalog(db);
    expect(catalog[0]?.operations[0]?.publishedRuleCount).toBe(1);

    const rules = await getPublishedRulesForOperation(db, opId);
    expect(rules).toHaveLength(1);
    expect(rules[0]?.control.articles.map((a) => a.articleId)).toEqual([articleId]);

    const op = await db.operation.findUniqueOrThrow({ where: { id: opId } });
    expect(op.reviewedById).toBe(actor.userId);
    expect(op.publishedById).toBe(actor.userId);
  });

  it("requires operation and control to be published before a rule", async () => {
    const rule = await createRule(db, actor, { ruleKey: "R-1", ...ruleInput() });
    await transitionStatus(db, actor, "rule", rule.id, "reviewed");
    await expect(transitionStatus(db, actor, "rule", rule.id, "published")).rejects.toMatchObject({
      code: "dependency_not_published",
    });
  });

  it("rejects rule conditions that do not match the operation's parameters", async () => {
    await expect(
      createRule(db, actor, { ruleKey: "R-1", ...ruleInput("dmz") }),
    ).rejects.toBeInstanceOf(ContentError);
  });

  it("editing published content sends it back to draft", async () => {
    await pub("operation", opId);
    const dt = await db.deviceType.findFirstOrThrow();
    await updateOperation(db, actor, opId, {
      code: "FW_MGMT",
      name: "Yeni ad",
      deviceTypeId: dt.id,
    });
    const op = await db.operation.findUniqueOrThrow({ where: { id: opId } });
    expect(op.status).toBe("draft");
    expect(op.reviewedById).toBeNull();
  });

  it("versions rules: published versions are immutable, new version supersedes old", async () => {
    await pub("operation", opId);
    const v1 = await createRule(db, actor, { ruleKey: "R-1", ...ruleInput() });
    await pub("rule", v1.id);

    await expect(updateRuleDraft(db, actor, v1.id, ruleInput("internal"))).rejects.toMatchObject({
      code: "immutable",
    });
    await expect(
      db.rule.update({ where: { id: v1.id }, data: { outcome: "compliant" } }),
    ).rejects.toThrow(/değiştirilemez/);

    const v2 = await createRuleVersion(db, actor, "R-1");
    expect(v2.version).toBe(2);
    expect(await createRuleVersion(db, actor, "R-1")).toMatchObject({ id: v2.id });
    await updateRuleDraft(db, actor, v2.id, { ...ruleInput("internal"), outcome: "compliant" });

    // v2 yayımlanana kadar v1 yayında kalır.
    expect((await getPublishedRulesForOperation(db, opId)).map((r) => r.version)).toEqual([1]);
    await pub("rule", v2.id);
    expect((await getPublishedRulesForOperation(db, opId)).map((r) => r.version)).toEqual([2]);
    expect((await db.rule.findUniqueOrThrow({ where: { id: v1.id } })).status).toBe("archived");
  });

  it("blocks publishing an operation whose parameters broke an existing rule", async () => {
    await createRule(db, actor, { ruleKey: "R-1", ...ruleInput() });
    await upsertParameter(db, actor, opId, {
      key: "source",
      label: "Kaynak",
      type: "enum",
      options: [{ value: "internal", label: "İç ağ" }],
    });
    await transitionStatus(db, actor, "operation", opId, "reviewed");
    await expect(transitionStatus(db, actor, "operation", opId, "published")).rejects.toMatchObject(
      {
        code: "invalid_conditions",
      },
    );
  });

  it("only deletes never-published drafts", async () => {
    await pub("operation", opId);
    await expect(deleteDraft(db, actor, "operation", opId)).rejects.toMatchObject({
      code: "invalid_transition",
    });
    const c = await createControl(db, actor, {
      code: "CTL-2",
      title: "t",
      description: "d",
      category: "c",
    });
    await deleteDraft(db, actor, "control", c.id);
    expect(await db.control.findUnique({ where: { id: c.id } })).toBeNull();
  });

  it("records every change in the append-only audit log", async () => {
    const logs = await db.auditLog.findMany({ where: { entityId: opId } });
    expect(logs.map((l) => l.action)).toEqual(["content.create"]);
    expect(logs[0]?.actorUserId).toBe(actor.userId);
    expect(logs[0]?.orgId).toBeNull();
  });

  it("refuses to publish content whose visible text contains PLACEHOLDER", async () => {
    const c = await createControl(db, actor, {
      code: "CTL-PH",
      title: "Başlık",
      description: "Açıklama — PLACEHOLDER: doğrulanacak",
      category: "erişim",
    });
    await transitionStatus(db, actor, "control", c.id, "reviewed");
    await expect(transitionStatus(db, actor, "control", c.id, "published")).rejects.toMatchObject({
      code: "placeholder_content",
      details: [{ path: "description" }],
    });

    const rule = await createRule(db, actor, {
      ruleKey: "R-PH",
      ...ruleInput(),
      evidenceRequired: ["Kayıt", "PLACEHOLDER kanıt"],
    });
    await pub("operation", opId);
    await transitionStatus(db, actor, "rule", rule.id, "reviewed");
    await expect(transitionStatus(db, actor, "rule", rule.id, "published")).rejects.toMatchObject({
      code: "placeholder_content",
      details: [{ path: "evidenceRequired" }],
    });
  });

  it("checks operation parameters for PLACEHOLDER and requires a published device type", async () => {
    await upsertParameter(db, actor, opId, {
      key: "zone",
      label: "PLACEHOLDER etiket",
      type: "text",
    });
    await transitionStatus(db, actor, "operation", opId, "reviewed");
    await expect(transitionStatus(db, actor, "operation", opId, "published")).rejects.toMatchObject(
      { code: "placeholder_content", details: [{ path: "parameters.zone" }] },
    );

    const dt = await createDeviceType(db, actor, { code: "SWITCH", name: "Switch" });
    const op2 = await createOperation(db, actor, { code: "SW_X", name: "X", deviceTypeId: dt.id });
    await transitionStatus(db, actor, "operation", op2.id, "reviewed");
    await expect(
      transitionStatus(db, actor, "operation", op2.id, "published"),
    ).rejects.toMatchObject({ code: "dependency_not_published" });
  });

  it("bulk-reviews and publishes a regulation's articles, skipping PLACEHOLDER ones", async () => {
    const reg = await db.regulation.findFirstOrThrow({ where: { code: "BIG" } });
    const real = await createArticle(db, actor, {
      regulationId: reg.id,
      number: "2",
      title: "Gerçek başlık",
      body: "Kaynaktan alınmış metin",
    });
    await createArticle(db, actor, {
      regulationId: reg.id,
      number: "3",
      title: "Başlık",
      body: "Metin kaynakta yok (PLACEHOLDER)",
    });

    expect(await bulkTransitionArticles(db, actor, reg.id, "published")).toEqual({
      updated: 0,
      skippedPlaceholder: 0,
    });
    expect(await bulkTransitionArticles(db, actor, reg.id, "reviewed")).toEqual({
      updated: 2,
      skippedPlaceholder: 0,
    });
    expect(await bulkTransitionArticles(db, actor, reg.id, "published")).toEqual({
      updated: 1,
      skippedPlaceholder: 1,
    });
    const row = await db.regulationArticle.findUniqueOrThrow({ where: { id: real.id } });
    expect(row).toMatchObject({ status: "published", publishedById: actor.userId });
    const logs = await db.auditLog.findMany({
      where: { entityId: real.id, action: "content.status" },
    });
    expect(logs).toHaveLength(2);
  });
});
