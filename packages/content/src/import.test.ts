import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { applyImport, stableStringify } from "./import";
import { actor, resetWithAdmin, testDb, testUrl } from "./test-helpers";
import { transitionStatus } from "./workflow";

const bundle = (outcome = "risky") => ({
  regulations: [{ code: "KVKK", name: "PLACEHOLDER", issuer: "PLACEHOLDER" }],
  articles: [
    { regulationCode: "KVKK", number: "PLACEHOLDER-1", title: "PLACEHOLDER", body: "PLACEHOLDER" },
  ],
  controls: [{ code: "CTL-LOG", title: "Log", description: "d", category: "log" }],
  controlArticleMaps: [
    { controlCode: "CTL-LOG", regulationCode: "KVKK", articleNumber: "PLACEHOLDER-1" },
  ],
  deviceTypes: [{ code: "FIREWALL", name: "Firewall" }],
  vendors: [{ code: "FORTINET", name: "Fortinet" }],
  operations: [
    { code: "FW_LOG", deviceTypeCode: "FIREWALL", vendorCode: "FORTINET", name: "Log ayarı" },
  ],
  parameters: [
    {
      operationCode: "FW_LOG",
      key: "remote_syslog",
      label: "Uzak syslog",
      type: "bool",
    },
  ],
  rules: [
    {
      ruleKey: "R-LOG-1",
      operationCode: "FW_LOG",
      controlCode: "CTL-LOG",
      conditions: { field: "params.remote_syslog", op: "eq", value: false },
      outcome,
      mustDo: ["PLACEHOLDER"],
    },
  ],
});

describe("stableStringify", () => {
  it("ignores key order", () => {
    expect(stableStringify({ b: 1, a: [{ y: 1, x: 2 }] })).toBe(
      stableStringify({ a: [{ x: 2, y: 1 }], b: 1 }),
    );
  });
});

describe.skipIf(!testUrl)("applyImport (integration)", () => {
  const db = testDb();

  beforeEach(async () => {
    await resetWithAdmin(db);
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  it("dry run reports the plan without writing", async () => {
    const r = await applyImport(db, actor, bundle(), { dryRun: true });
    expect(r.ok).toBe(true);
    expect(r.summary.rules.created).toBe(1);
    expect(r.summary.controlArticleMaps.created).toBe(1);
    expect(await db.operation.count()).toBe(0);
    expect(await db.auditLog.count()).toBe(0);
  });

  it("imports everything as draft", async () => {
    const r = await applyImport(db, actor, bundle(), { dryRun: false });
    expect(r.ok).toBe(true);
    const op = await db.operation.findUniqueOrThrow({ where: { code: "FW_LOG" } });
    expect(op.status).toBe("draft");
    const rule = await db.rule.findFirstOrThrow({ where: { ruleKey: "R-LOG-1" } });
    expect(rule).toMatchObject({ version: 1, status: "draft" });
  });

  it("is idempotent: re-import leaves records unchanged", async () => {
    await applyImport(db, actor, bundle(), { dryRun: false });
    const r = await applyImport(db, actor, bundle(), { dryRun: false });
    expect(r.ok).toBe(true);
    for (const s of Object.values(r.summary)) {
      expect(s.created + s.updated).toBe(0);
    }
  });

  it("opens a new rule version when a published rule changes", async () => {
    await applyImport(db, actor, bundle(), { dryRun: false });
    for (const [entity, id] of [
      ["regulation", (await db.regulation.findFirstOrThrow()).id],
      ["article", (await db.regulationArticle.findFirstOrThrow()).id],
      ["control", (await db.control.findFirstOrThrow()).id],
      ["deviceType", (await db.deviceType.findFirstOrThrow()).id],
      ["operation", (await db.operation.findFirstOrThrow()).id],
      ["rule", (await db.rule.findFirstOrThrow()).id],
    ] as const) {
      await transitionStatus(db, actor, entity, id, "reviewed");
      await transitionStatus(db, actor, entity, id, "published");
    }

    const r = await applyImport(db, actor, bundle("non_compliant"), { dryRun: false });
    expect(r.ok).toBe(true);
    expect(r.summary.rules.updated).toBe(1);
    const versions = await db.rule.findMany({ orderBy: { version: "asc" } });
    expect(versions.map((v) => [v.version, v.status, v.outcome])).toEqual([
      [1, "published", "risky"],
      [2, "draft", "non_compliant"],
    ]);
    // Değişmeyen içerik yayında kalır.
    expect((await db.operation.findFirstOrThrow()).status).toBe("published");
  });

  it("reports unresolved references and writes nothing (all or nothing)", async () => {
    const b = bundle();
    b.operations[0]!.deviceTypeCode = "ROUTER";
    b.rules[0]!.conditions = { field: "params.nope", op: "exists" } as never;
    const r = await applyImport(db, actor, b, { dryRun: false });
    expect(r.ok).toBe(false);
    expect(r.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entity: "operations", row: 1, field: "deviceTypeCode" }),
        expect.objectContaining({ entity: "parameters", row: 1 }),
        expect.objectContaining({ entity: "rules", row: 1 }),
      ]),
    );
    expect(await db.regulation.count()).toBe(0);
  });

  it("validates rule conditions against imported parameters", async () => {
    const b = bundle();
    b.rules[0]!.conditions = { field: "params.remote_syslog", op: "eq", value: "hayır" } as never;
    const r = await applyImport(db, actor, b, { dryRun: true });
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ entity: "rules", field: "conditions.value" });
  });
});
