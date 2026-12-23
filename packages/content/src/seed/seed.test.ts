import { verifyPassword } from "better-auth/crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { validateImportBundle } from "@uyumkontrol/shared";
import { applyImport } from "../import";
import { resetWithAdmin, testDb, testUrl, actor } from "../test-helpers";
import { ensurePlatformAdmin } from "../admin";
import { seedBundle } from "./bundle";
import { loadRegulationBundles, removePlaceholderArticles } from "./regulations";

describe("seed bundle", () => {
  it("is a valid import bundle with 3 device types and 3–5 operations each", () => {
    const r = validateImportBundle(seedBundle);
    expect(r.ok).toBe(true);
    const counts = new Map<string, number>();
    for (const op of seedBundle.operations) {
      counts.set(op.deviceTypeCode, (counts.get(op.deviceTypeCode) ?? 0) + 1);
    }
    expect(counts.size).toBe(3);
    for (const n of counts.values()) expect(n).toBeGreaterThanOrEqual(3);
    for (const n of counts.values()) expect(n).toBeLessThanOrEqual(5);
  });

  it("contains no regulation content and only PLACEHOLDER rule texts", () => {
    expect(seedBundle).not.toHaveProperty("regulations");
    expect(seedBundle).not.toHaveProperty("articles");
    expect(seedBundle).not.toHaveProperty("controlArticleMaps");
    for (const r of seedBundle.rules) {
      for (const s of [...r.mustDo, ...r.mustNotDo, ...r.evidenceRequired]) {
        expect(s).toMatch(/^PLACEHOLDER/);
      }
    }
  });
});

describe.skipIf(!testUrl)("seed (integration)", () => {
  const db = testDb();
  beforeEach(async () => {
    await resetWithAdmin(db);
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  it("loads the official regulation bundles and the sample content as draft", async () => {
    const regs = await applyImport(db, actor, loadRegulationBundles(), { dryRun: false });
    expect(regs.issues).toEqual([]);
    expect(regs.summary.articles.created).toBeGreaterThan(1000);
    const again = await applyImport(db, actor, loadRegulationBundles(), { dryRun: true });
    expect(again.summary.articles).toMatchObject({ created: 0, updated: 0 });

    const r = await applyImport(db, actor, seedBundle, { dryRun: false });
    expect(r.issues).toEqual([]);
    const statuses = await db.rule.groupBy({ by: ["status"], _count: true });
    expect(statuses).toEqual([{ status: "draft", _count: seedBundle.rules.length }]);
    expect(await db.regulationArticle.count({ where: { status: { not: "draft" } } })).toBe(0);
  }, 120_000);

  it("removes never-published PLACEHOLDER articles and their control mappings", async () => {
    await applyImport(
      db,
      actor,
      {
        regulations: [{ code: "BIG", name: "PLACEHOLDER", issuer: "PLACEHOLDER" }],
        articles: [{ regulationCode: "BIG", number: "PLACEHOLDER-1", title: "P", body: "P" }],
        controls: [{ code: "CTL-1", title: "P", description: "P", category: "P" }],
        controlArticleMaps: [
          { controlCode: "CTL-1", regulationCode: "BIG", articleNumber: "PLACEHOLDER-1" },
        ],
      },
      { dryRun: false },
    );
    expect(await removePlaceholderArticles(db, actor)).toBe(1);
    expect(await db.regulationArticle.count()).toBe(0);
    expect(await db.controlArticleMap.count()).toBe(0);
    expect(await db.control.count()).toBe(1);
  });

  it("creates a platform admin idempotently with a verifiable password", async () => {
    const a = await ensurePlatformAdmin(db, {
      email: "Boss@Example.test",
      password: "correct-horse-battery",
    });
    const b = await ensurePlatformAdmin(db, {
      email: "boss@example.test",
      password: "correct-horse-battery-2",
    });
    expect(a.created).toBe(true);
    expect(b).toEqual({ id: a.id, created: false });
    const account = await db.account.findFirstOrThrow({ where: { userId: a.id } });
    expect(
      await verifyPassword({ hash: account.password!, password: "correct-horse-battery-2" }),
    ).toBe(true);
    expect((await db.user.findUniqueOrThrow({ where: { id: a.id } })).platformRole).toBe("admin");
  });
});
