import { expect, test } from "@playwright/test";
import { CISCO_SAMPLE } from "@uyumkontrol/config-parser/samples";
import {
  createArticle,
  createControl,
  createDeviceType,
  createOperation,
  createRegulation,
  createRule,
  ensureCredentialUser,
  setControlArticles,
  transitionStatus,
  upsertParameter,
  type ContentEntity,
} from "@uyumkontrol/content";
import { createPrismaClient } from "@uyumkontrol/db";
import { e2eDatabaseUrl } from "./env";
import { E2E_ADMIN } from "./global-setup";

/**
 * Config taraması: yükle → soruları cevapla → sonucu gör → maskeli kopyayı indir.
 * Tarama sabit işlem kodlarını (SW_MGMT_ACCESS) kullandığından işlem yoksa oluşturulur; kural ve
 * mevzuat her çalıştırmada testin kendisine aittir ve yalnızca test kurumuna uygulanır.
 */
const run = Date.now().toString(36).toUpperCase();
const engineer = {
  email: `e2e-tarama-${run.toLowerCase()}@uyumkontrol.local`,
  password: "e2e-tarama-parola-123",
};

test.beforeAll(async () => {
  const db = createPrismaClient(e2eDatabaseUrl);
  try {
    const admin = await ensureCredentialUser(db, { ...E2E_ADMIN, name: "E2E Admin" }, "admin");
    const actor = { userId: admin.id };
    const pub = async (e: ContentEntity, id: string) => {
      await transitionStatus(db, actor, e, id, "reviewed");
      await transitionStatus(db, actor, e, id, "published");
    };
    let op = await db.operation.findUnique({ where: { code: "SW_MGMT_ACCESS" } });
    if (!op) {
      const dt = await createDeviceType(db, actor, {
        code: `E2E-${run}-SCAN`,
        name: `E2E Tarama ${run}`,
      });
      await pub("deviceType", dt.id);
      op = await createOperation(db, actor, {
        code: "SW_MGMT_ACCESS",
        name: "E2E yönetim erişimi",
        deviceTypeId: dt.id,
      });
      await upsertParameter(db, actor, op.id, {
        key: "mgmt_protocols",
        label: "Yönetim protokolleri",
        type: "multi_enum",
        required: true,
        options: ["https", "ssh", "http", "telnet"].map((v) => ({ value: v, label: v })),
      });
      await pub("operation", op.id);
    }
    const reg = await createRegulation(db, actor, {
      code: `E2E-${run}-SREG`,
      name: `E2E tarama mevzuatı ${run}`,
      issuer: "E2E",
    });
    const art = await createArticle(db, actor, {
      regulationId: reg.id,
      number: "E2E-42",
      title: "E2E şifreli yönetim maddesi",
      body: "E2E test metni",
    });
    const ctl = await createControl(db, actor, {
      code: `E2E-${run}-SCTL`,
      title: "E2E şifreli yönetim kontrolü",
      description: "E2E test açıklaması",
      category: "Erişim",
    });
    await setControlArticles(db, actor, ctl.id, [art.id]);
    await pub("regulation", reg.id);
    await pub("article", art.id);
    await pub("control", ctl.id);
    const rule = await createRule(db, actor, {
      ruleKey: `E2E-${run}-SR`,
      operationId: op.id,
      controlId: ctl.id,
      conditions: { field: "params.mgmt_protocols", op: "contains", value: "telnet" },
      outcome: "non_compliant",
      mustDo: ["E2E: Telnet'i kapatın"],
      mustNotDo: [],
      evidenceRequired: [],
    });
    await pub("rule", rule.id);
    const user = await ensureCredentialUser(db, { ...engineer, name: `E2E Tarama ${run}` });
    await db.organization.create({
      data: {
        name: `E2E Tarama Kurumu ${run}`,
        slug: `e2e-tarama-${run.toLowerCase()}`,
        profile: { create: { regulations: [reg.code] } },
        memberships: { create: { userId: user.id, role: "engineer" } },
      },
    });
  } finally {
    await db.$disconnect();
  }
});

test("engineer uploads a Cisco config and sees findings with lines and articles", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await page.goto("/kontrol");
  await page.getByLabel("E-posta").fill(engineer.email);
  await page.getByLabel("Parola").fill(engineer.password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.getByRole("link", { name: "Config tarama" }).click();
  await page.getByRole("link", { name: "Config tara", exact: true }).click();

  const form = page.getByTestId("scan-upload");
  const upload = async (name: string, text: string) => {
    await form
      .getByLabel(/Config dosyası/)
      .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
    await form.getByRole("button", { name: "Yükle ve devam et" }).click();
  };
  await upload("not.txt", "merhaba dünya");
  await expect(form.getByRole("alert")).toContainText("üretici tanınamadı");

  await upload("sw-kat1.txt", CISCO_SAMPLE);
  await expect(page.getByRole("heading", { name: "SW-KAT1" })).toBeVisible();
  const questions = page.getByTestId("scan-questions");
  await questions.getByLabel(/VLAN 10/).selectOption("user");
  await questions.getByRole("button", { name: "Taramayı başlat" }).click();

  await expect(page.getByTestId("scan-status")).toHaveText("Uygun Değil");
  const finding = page.getByTestId("scan-finding").first();
  await expect(finding).toContainText("E2E şifreli yönetim kontrolü");
  await expect(finding).toContainText("E2E-42");
  await finding.getByTestId("scan-target").locator("summary").click();
  await expect(finding).toContainText("transport input telnet ssh");
  await expect(page.locator("body")).not.toContainText("GIZLI");

  const href = (await page.getByTestId("masked-download").getAttribute("href"))!;
  const masked = await page.request.get(href);
  expect(masked.status()).toBe(200);
  expect(await masked.text()).toContain("snmp-server community ********");
  expect(await masked.text()).not.toContain("GIZLI");

  const reportHref = (await page.getByTestId("report-download").getAttribute("href"))!;
  const report = await page.request.get(reportHref);
  expect(report.status()).toBe(200);
  expect(report.headers()["content-type"]).toBe("application/pdf");
  expect(report.headers()["content-disposition"]).toContain("tarama-raporu-SW-KAT1-");
  expect((await report.body()).subarray(0, 5).toString()).toBe("%PDF-");

  // Oturumsuz istek maskeli kopyaya ve rapora erişemez.
  const anonymous = await browser.newContext();
  for (const h of [href, reportHref]) {
    expect((await anonymous.request.get(new URL(h, page.url()).href)).status()).toBe(404);
  }
  await anonymous.close();

  await page.getByRole("link", { name: "Taramalara dön" }).click();
  await expect(page.getByTestId("scan-row")).toHaveCount(1);
});
