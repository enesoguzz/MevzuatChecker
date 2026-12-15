import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { OrgProfileInput } from "@uyumkontrol/rules-engine";
import { evaluateOperation, loadEngineSnapshot } from "./engine-snapshot";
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

describe.skipIf(!testUrl)("engine snapshot (integration)", () => {
  const db = testDb();
  const pub = async (entity: ContentEntity, id: string) => {
    await transitionStatus(db, actor, entity, id, "reviewed");
    await transitionStatus(db, actor, entity, id, "published");
  };

  const org: OrgProfileInput = {
    sector: null,
    isCriticalInfrastructure: false,
    processesPersonalData: false,
    regulations: ["BIG"],
  };

  let opId: string;
  let controlId: string;
  let bigArticleId: string;

  beforeEach(async () => {
    await resetWithAdmin(db);
    const big = await createRegulation(db, actor, {
      code: "BIG",
      name: "PLACEHOLDER BIG",
      issuer: "PLACEHOLDER",
    });
    const kvkk = await createRegulation(db, actor, {
      code: "KVKK",
      name: "PLACEHOLDER KVKK",
      issuer: "PLACEHOLDER",
    });
    bigArticleId = (
      await createArticle(db, actor, {
        regulationId: big.id,
        number: "PLACEHOLDER-1",
        title: "PLACEHOLDER",
        body: "PLACEHOLDER",
      })
    ).id;
    const kvkkArticle = await createArticle(db, actor, {
      regulationId: kvkk.id,
      number: "PLACEHOLDER-2",
      title: "PLACEHOLDER",
      body: "PLACEHOLDER",
    });
    controlId = (
      await createControl(db, actor, {
        code: "CTL-1",
        title: "PLACEHOLDER kontrol",
        description: "d",
        category: "erişim",
      })
    ).id;
    await setControlArticles(db, actor, controlId, [bigArticleId, kvkkArticle.id]);
    const dt = await createDeviceType(db, actor, { code: "FIREWALL", name: "Firewall" });
    opId = (
      await createOperation(db, actor, { code: "FW_MGMT", name: "Yönetim", deviceTypeId: dt.id })
    ).id;
    await upsertParameter(db, actor, opId, {
      key: "source",
      label: "Kaynak",
      type: "enum",
      required: true,
      options: [
        { value: "internal", label: "İç ağ" },
        { value: "wan", label: "WAN" },
      ],
    });
    // KVKK mevzuatı ve maddesi taslak kalır.
    for (const [e, id] of [
      ["regulation", big.id],
      ["article", bigArticleId],
      ["control", controlId],
      ["deviceType", dt.id],
      ["operation", opId],
    ] as const) {
      await pub(e, id);
    }
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  const rule = (ruleKey: string, value: string, outcome: "risky" | "compliant") => ({
    ruleKey,
    operationId: opId,
    controlId,
    conditions: { field: "params.source", op: "eq", value },
    outcome,
    mustDo: ["PLACEHOLDER"],
  });

  it("returns null for an unknown or unpublished operation", async () => {
    expect(await loadEngineSnapshot(db, "missing")).toBeNull();
    const dt = await db.deviceType.findFirstOrThrow();
    const draftOp = await createOperation(db, actor, {
      code: "FW_OTHER",
      name: "Taslak işlem",
      deviceTypeId: dt.id,
    });
    expect(await loadEngineSnapshot(db, draftOp.id)).toBeNull();
    expect(await loadEngineSnapshot(db, draftOp.id, { includeDrafts: true })).not.toBeNull();
  });

  it("uses only published rules and published articles by default", async () => {
    const r1 = await createRule(db, actor, rule("R-WAN", "wan", "risky"));
    await pub("rule", r1.id);
    await createRule(db, actor, rule("R-INT", "internal", "compliant")); // taslak

    const snap = await loadEngineSnapshot(db, opId);
    expect(snap?.rules.map((r) => r.ruleKey)).toEqual(["R-WAN"]);
    expect(snap?.rules[0]?.articles.map((a) => a.id)).toEqual([bigArticleId]);
    expect(snap?.operation.parameters.map((p) => p.key)).toEqual(["source"]);
    expect(snap?.contentUpdatedAt).toEqual(expect.any(String));

    const res = await evaluateOperation(db, {
      operationId: opId,
      orgProfile: org,
      params: { source: "wan" },
    });
    expect(res?.output).toMatchObject({
      ok: true,
      result: { overallStatus: "risky", ruleVersions: [{ ruleKey: "R-WAN", version: 1 }] },
    });
    const internal = await evaluateOperation(db, {
      operationId: opId,
      orgProfile: org,
      params: { source: "internal" },
    });
    expect(internal?.output).toMatchObject({
      ok: true,
      result: { overallStatus: "not_evaluated" },
    });
  });

  it("includes drafts and the newest open version only when asked", async () => {
    const v1 = await createRule(db, actor, rule("R-WAN", "wan", "risky"));
    await pub("rule", v1.id);
    const v2 = await createRuleVersion(db, actor, "R-WAN");
    await updateRuleDraft(db, actor, v2.id, {
      operationId: opId,
      controlId,
      conditions: { field: "params.source", op: "eq", value: "wan" },
      outcome: "non_compliant",
      mustDo: ["PLACEHOLDER"],
    });

    const published = await evaluateOperation(db, {
      operationId: opId,
      orgProfile: org,
      params: { source: "wan" },
    });
    expect(published?.output).toMatchObject({ ok: true, result: { overallStatus: "risky" } });

    const draft = await evaluateOperation(db, {
      operationId: opId,
      orgProfile: { ...org, regulations: ["KVKK"] },
      params: { source: "wan" },
      includeDrafts: true,
    });
    expect(draft?.snapshot.rules.map((r) => [r.ruleKey, r.version, r.status])).toEqual([
      ["R-WAN", 2, "draft"],
    ]);
    // Taslak KVKK maddesi yalnızca deneme modunda görünür.
    expect(draft?.output).toMatchObject({
      ok: true,
      result: {
        overallStatus: "non_compliant",
        findings: [{ ruleKey: "R-WAN", ruleVersion: 2, articles: [{ regulationCode: "KVKK" }] }],
      },
    });
  });

  it("drops findings whose articles are outside the org's regulations", async () => {
    const r1 = await createRule(db, actor, rule("R-WAN", "wan", "risky"));
    await pub("rule", r1.id);
    const res = await evaluateOperation(db, {
      operationId: opId,
      orgProfile: { ...org, regulations: ["KVKK"] },
      params: { source: "wan" },
    });
    expect(res?.output).toMatchObject({
      ok: true,
      result: {
        overallStatus: "not_evaluated",
        findings: [],
        excluded: [{ ruleKey: "R-WAN", reason: "no_applicable_articles" }],
      },
    });
  });

  it("reports invalid params instead of evaluating", async () => {
    const res = await evaluateOperation(db, { operationId: opId, orgProfile: org, params: {} });
    expect(res?.output).toMatchObject({
      ok: false,
      error: "invalid_params",
      paramErrors: [{ key: "source", code: "required" }],
    });
  });
});
