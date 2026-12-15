import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  createArticle,
  createControl,
  createDeviceType,
  createOperation,
  createRegulation,
  createRule,
  createRuleVersion,
  ensurePlatformAdmin,
  setControlArticles,
  transitionStatus,
  updateRuleDraft,
  upsertParameter,
  type ContentEntity,
} from "@uyumkontrol/content";
import { createPrismaClient } from "@uyumkontrol/db";
import { config } from "dotenv";
import { E2E_ADMIN } from "./global-setup";
import { signIn } from "./helpers";

/**
 * Faz 2: Admin "Kural deneme" ekranı motor sonucunu gösterir; taslak kurallar yalnızca
 * istenirse dahil edilir; kurumun mevzuatı dışındaki bulgular düşer.
 */

config({ path: path.resolve(import.meta.dirname, "../../../.env"), quiet: true });

const run = Date.now().toString(36).toUpperCase();
const code = (s: string) => `E2E-${run}-${s}`;
const opName = `E2E deneme işlemi ${run}`;
const regA = code("REGA");
const regB = code("REGB");

test.beforeAll(async () => {
  const db = createPrismaClient(process.env.DATABASE_URL);
  try {
    const user = await ensurePlatformAdmin(db, { ...E2E_ADMIN, name: "E2E Admin" });
    const actor = { userId: user.id };
    const pub = async (e: ContentEntity, id: string) => {
      await transitionStatus(db, actor, e, id, "reviewed");
      await transitionStatus(db, actor, e, id, "published");
    };
    const reg = await createRegulation(db, actor, {
      code: regA,
      name: "PLACEHOLDER",
      issuer: "PLACEHOLDER",
    });
    await createRegulation(db, actor, { code: regB, name: "PLACEHOLDER", issuer: "PLACEHOLDER" });
    const art = await createArticle(db, actor, {
      regulationId: reg.id,
      number: "PLACEHOLDER-1",
      title: "PLACEHOLDER madde",
      body: "PLACEHOLDER",
    });
    const ctl = await createControl(db, actor, {
      code: code("CTL"),
      title: "PLACEHOLDER kontrol",
      description: "PLACEHOLDER",
      category: "Erişim",
    });
    await setControlArticles(db, actor, ctl.id, [art.id]);
    const dt = await createDeviceType(db, actor, { code: code("DT"), name: `E2E DT ${run}` });
    const op = await createOperation(db, actor, {
      code: code("OP"),
      name: opName,
      deviceTypeId: dt.id,
    });
    await upsertParameter(db, actor, op.id, {
      key: "source",
      label: "Kaynak",
      type: "enum",
      required: true,
      options: [
        { value: "internal", label: "İç ağ" },
        { value: "wan", label: "WAN" },
      ],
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
    const body = {
      operationId: op.id,
      controlId: ctl.id,
      conditions: { field: "params.source", op: "eq", value: "wan" },
      mustDo: ["PLACEHOLDER yapılacak"],
    };
    const v1 = await createRule(db, actor, { ruleKey: code("R"), ...body, outcome: "risky" });
    await pub("rule", v1.id);
    const v2 = await createRuleVersion(db, actor, code("R"));
    await updateRuleDraft(db, actor, v2.id, { ...body, outcome: "non_compliant" });
  } finally {
    await db.$disconnect();
  }
});

test("admin evaluates an operation with published and draft rules", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.getByRole("link", { name: "Kural deneme" }).click();
  await expect(page.getByRole("heading", { name: "Kural deneme" })).toBeVisible();

  await page.getByLabel("İşlem").selectOption({ label: `${code("OP")} — ${opName}` });
  await page.getByRole("button", { name: "İşlemi seç" }).click();

  const form = page.getByTestId("trial-form");
  const result = page.getByTestId("trial-result");
  const overall = page.getByTestId("overall-status");

  // Zorunlu parametre boş → değerlendirilmez.
  await form.getByRole("button", { name: "Değerlendir" }).click();
  await expect(result).toContainText("source: zorunlu");

  // Yayımlanmış v1: Riskli.
  await page.getByTestId("trial-form").getByLabel("Kaynak (source) *").selectOption("wan");
  await page
    .getByTestId("trial-form")
    .getByLabel(new RegExp(`^${regA}`))
    .check();
  await page.getByTestId("trial-form").getByRole("button", { name: "Değerlendir" }).click();
  await expect(overall).toHaveText("Riskli");
  await expect(page.getByTestId("finding")).toContainText(`${regA} PLACEHOLDER-1`);
  await expect(page.getByTestId("rule-versions")).toHaveText(`${code("R")} v1`);

  // Taslak v2 dahil: Uygun Değil.
  await page
    .getByTestId("trial-form")
    .getByLabel(/Taslak içeriği dahil et/)
    .check();
  await page.getByTestId("trial-form").getByRole("button", { name: "Değerlendir" }).click();
  await expect(overall).toHaveText("Uygun Değil");
  await expect(page.getByTestId("rule-versions")).toHaveText(`${code("R")} v2`);

  // Kurum yalnızca başka mevzuata tabi: bulgu düşer → Değerlendirilemedi.
  await page
    .getByTestId("trial-form")
    .getByLabel(new RegExp(`^${regA}`))
    .uncheck();
  await page
    .getByTestId("trial-form")
    .getByLabel(new RegExp(`^${regB}`))
    .check();
  await page.getByTestId("trial-form").getByRole("button", { name: "Değerlendir" }).click();
  await expect(overall).toHaveText("Değerlendirilemedi");
  await expect(result).toContainText("Kapsam dışı kalan kurallar");
});
