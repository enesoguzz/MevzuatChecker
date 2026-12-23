import { tenantDb, type TenantDb } from "@uyumkontrol/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { CISCO_SAMPLE } from "../../config-parser/src/samples/cisco";
import { FORTIOS_SAMPLE } from "../../config-parser/src/samples/fortios";
import { applyImport } from "./import";
import {
  combineStatuses,
  completeScan,
  createScan,
  getScan,
  listScans,
  scanQuestions,
} from "./scans";
import { demoBundle } from "./seed/demo";
import { actor, resetWithAdmin, testDb, testUrl } from "./test-helpers";
import type { ContentEntity } from "./types";
import { transitionStatus } from "./workflow";

const bytes = (s: string) => new TextEncoder().encode(s);

describe("combineStatuses", () => {
  it("takes the worst and never hides an unevaluated target behind compliant", () => {
    expect(combineStatuses([])).toBe("not_evaluated");
    expect(combineStatuses(["compliant", "compliant"])).toBe("compliant");
    expect(combineStatuses(["compliant", "not_evaluated"])).toBe("not_evaluated");
    expect(combineStatuses(["not_evaluated", "risky", "conditional"])).toBe("risky");
  });
});

describe.skipIf(!testUrl)("config scans (integration)", () => {
  const db = testDb();
  const user = { userId: "eng-1" };
  let a: TenantDb;
  let b: TenantDb;

  beforeEach(async () => {
    await resetWithAdmin(db);
    await db.user.create({
      data: { id: user.userId, name: "Mühendis", email: "eng@example.test" },
    });
    // Demo kuralları, tek bir test mevzuatına eşlenmiş olarak (resmî paketler yüklenmeden).
    const pairs = new Map(
      demoBundle.controlArticleMaps.map((m) => [`${m.regulationCode}/${m.articleNumber}`, m]),
    );
    const r = await applyImport(
      db,
      actor,
      {
        ...demoBundle,
        regulations: ["BIG", "BDDK-BS"].map((code) => ({
          code,
          name: `TEST ${code}`,
          issuer: "T",
        })),
        articles: [...pairs.values()].map((m) => ({
          regulationCode: m.regulationCode,
          number: m.articleNumber,
          title: "TEST",
          body: "TEST",
        })),
      },
      { dryRun: false },
    );
    if (!r.ok) throw new Error(JSON.stringify(r.issues.slice(0, 3)));
    for (const [entity, rows] of [
      ["regulation", await db.regulation.findMany()],
      ["article", await db.regulationArticle.findMany()],
      ["control", await db.control.findMany()],
      ["deviceType", await db.deviceType.findMany()],
      ["operation", await db.operation.findMany()],
      ["rule", await db.rule.findMany()],
    ] as [ContentEntity, { id: string }[]][]) {
      for (const { id } of rows) {
        await transitionStatus(db, actor, entity, id, "reviewed");
        await transitionStatus(db, actor, entity, id, "published");
      }
    }
    const org = async (slug: string) =>
      tenantDb(
        db,
        (
          await db.organization.create({
            data: { name: slug, slug, profile: { create: { regulations: ["BIG", "BDDK-BS"] } } },
          })
        ).id,
      );
    a = await org("a");
    b = await org("b");
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  const create = (text: string, o = {}) =>
    createScan(a, user, { fileName: "C:\\yedek\\cihaz.txt", data: bytes(text), ...o });

  it("stores only the masked copy", async () => {
    const { id } = await create(FORTIOS_SAMPLE);
    const row = await db.configScan.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ vendor: "fortios", status: "pending", fileName: "cihaz.txt" });
    expect(row.maskedConfig).toContain("set psksecret ********");
    const everything = JSON.stringify([
      row,
      await db.auditLog.findMany({ select: { after: true, meta: true } }),
    ]);
    expect(everything).not.toContain("GIZLI");
  });

  it("evaluates every Cisco target with published rules and links lines", async () => {
    const { id } = await create(CISCO_SAMPLE);
    await completeScan(db, a, user, id, { "vlan:10": "user", "vlan:99": "management" });
    const scan = (await getScan(a, id))!;
    const s = scan.stored!;
    const target = (n: string) => s.targets.find((t) => t.name === n)!;
    const keys = (n: string) => target(n).findings.map((f) => s.rules[f]!.ruleKey);

    expect(scan).toMatchObject({ status: "completed", overallStatus: "non_compliant" });
    expect(keys("SW-KAT1")).toEqual(["R-SW-MGMT-INSECURE"]);
    expect(target("GigabitEthernet1/0/1").overallStatus).toBe("compliant");
    expect(keys("GigabitEthernet1/0/2")).toEqual(["R-SW-PORT-OPEN"]);
    expect(keys("GigabitEthernet1/0/6")).toContain("R-SW-PORT-MGMT-VLAN");
    expect(keys("Port-channel1")).toEqual(["R-SW-PORT-TRUNK-ALL"]);
    expect(target("GigabitEthernet1/0/8").overallStatus).toBe("compliant");
    // İzleme modundaki port "Uygun" sayılmaz.
    expect(target("GigabitEthernet1/0/3").overallStatus).toBe("not_evaluated");
    expect(target("GigabitEthernet1/0/3").unknown.map((u) => [u.key, u.reason])).toEqual([
      ["nac_8021x", "open_mode"],
    ]);

    const masked = scan.maskedConfig.split("\n");
    for (const t of s.targets) {
      expect(t.lines.length).toBeGreaterThan(0);
      for (const l of t.lines) expect(masked[l.n - 1]!.trimEnd()).toBe(l.text);
    }
    expect(JSON.stringify(s)).not.toContain("GIZLI");
  });

  it("evaluates FortiGate policies per zone combination", async () => {
    const { id } = await create(FORTIOS_SAMPLE);
    await completeScan(db, a, user, id, {
      "if:wan1": "wan",
      "if:internal": "internal",
      "if:dmz": "dmz",
    });
    const s = (await getScan(a, id))!.stored!;
    const keys = (n: string) =>
      s.targets.find((t) => t.name === n)!.findings.map((f) => s.rules[f]!.ruleKey);
    expect(keys("wan1")).toEqual(["R-FW-MGMT-WAN-OPEN"]);
    expect(keys("internal")).toEqual(["R-FW-MGMT-INSECURE"]);
    expect(keys("3")).toEqual(["R-FW-POLICY-NOLOG"]);
    expect(s.targets.find((t) => t.name === "2")!.unknown[0]).toMatchObject({
      key: "source_zone",
      reason: "not_answered",
    });
  });

  it("gives the same result for the same file and answers", async () => {
    const now = new Date("2026-12-23T00:00:00Z");
    const results = [];
    for (let i = 0; i < 2; i++) {
      const { id } = await create(CISCO_SAMPLE);
      await completeScan(db, a, user, id, { "vlan:10": "user" }, now);
      results.push((await getScan(a, id))!.stored);
    }
    expect(results[0]).toEqual(results[1]);
  });

  it("does not report compliant when an operation is not published", async () => {
    const op = await db.operation.findUniqueOrThrow({ where: { code: "SW_MGMT_ACCESS" } });
    await transitionStatus(db, actor, "operation", op.id, "archived");
    const { id } = await create(
      "interface GigabitEthernet1/0/1\n switchport mode trunk\n switchport trunk allowed vlan 10\nline vty 0 4\n transport input ssh\n",
    );
    await completeScan(db, a, user, id, {});
    const s = (await getScan(a, id))!.stored!;
    expect(s.targets.map((t) => t.overallStatus)).toEqual(["compliant"]);
    expect(s.unpublished).toEqual([{ operationCode: "SW_MGMT_ACCESS", targets: 1 }]);
    expect(s.overallStatus).toBe("not_evaluated");
  });

  it("keeps scans private to the organization and completes them once", async () => {
    const { id } = await create(CISCO_SAMPLE);
    expect(await getScan(b, id)).toBeNull();
    expect((await listScans(b)).total).toBe(0);
    await expect(completeScan(db, b, user, id, {})).rejects.toMatchObject({ code: "not_found" });
    const scan = (await getScan(a, id))!;
    expect(scanQuestions(scan).map((q) => q.id)).toEqual(["vlan:1", "vlan:10", "vlan:99"]);
    await completeScan(db, a, user, id, {});
    await expect(completeScan(db, a, user, id, {})).rejects.toMatchObject({
      code: "invalid_transition",
    });
  });

  it("rejects unreadable files without echoing content", async () => {
    const message = async (p: Promise<unknown>) => {
      const e = await p.then(
        () => null,
        (x: { details: { message: string }[] }) => x,
      );
      return e?.details[0]?.message;
    };
    expect(await message(create("merhaba"))).toBe("config_unknown_vendor");
    expect(await message(create("merhaba", { vendor: "fortios" }))).toBe("config_nothing_found");
    expect(await message(create("#FGBK|x", { vendor: "fortios" }))).toBe("config_encrypted_backup");
    expect(await message(create(CISCO_SAMPLE, { vendor: "fortios" }))).toBeDefined();
    expect(await db.configScan.count()).toBe(0);
  });
});
