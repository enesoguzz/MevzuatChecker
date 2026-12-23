import { expect, test } from "@playwright/test";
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
import { E2E_ADMIN } from "./global-setup";
import { e2eDatabaseUrl } from "./env";

/**
 * Faz 3 kabul: kullanıcı giriş yapar, bir switch işlemini kontrol eder, sonucu görür,
 * kaydeder, kanıt ekler, uygulandı olarak işaretler ve kontrolü geçmişte görür.
 * Test kendi (E2E) içeriğini oluşturur; gerçek mevzuat içeriğine dokunmaz.
 */

const run = Date.now().toString(36).toUpperCase();
const code = (s: string) => `E2E-${run}-${s}`;
const deviceName = `E2E Switch ${run}`;
const opName = `E2E port açma ${run}`;
const ticket = `CHG-${run}`;
const engineer = {
  email: `e2e-muhendis-${run.toLowerCase()}@uyumkontrol.local`,
  password: "e2e-muhendis-parola-123",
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
    const reg = await createRegulation(db, actor, {
      code: code("REG"),
      name: `E2E test mevzuatı ${run}`,
      issuer: "E2E",
    });
    const art = await createArticle(db, actor, {
      regulationId: reg.id,
      number: "E2E-7",
      title: "E2E port kimlik denetimi maddesi",
      body: "E2E test metni",
    });
    const ctl = await createControl(db, actor, {
      code: code("CTL"),
      title: "E2E port kimlik doğrulama kontrolü",
      description: "E2E test açıklaması",
      category: "Ağ güvenliği",
    });
    await setControlArticles(db, actor, ctl.id, [art.id]);
    const dt = await createDeviceType(db, actor, { code: code("SW"), name: deviceName });
    const op = await createOperation(db, actor, {
      code: code("PORT"),
      name: opName,
      deviceTypeId: dt.id,
    });
    await upsertParameter(db, actor, op.id, {
      key: "nac",
      label: "802.1X etkin mi?",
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
    const rule = await createRule(db, actor, {
      ruleKey: code("R"),
      operationId: op.id,
      controlId: ctl.id,
      conditions: { field: "params.nac", op: "eq", value: false },
      outcome: "conditional",
      mustDo: ["E2E: 802.1X'i etkinleştirin"],
      mustNotDo: ["E2E: kimliksiz port açmayın"],
      evidenceRequired: ["E2E: port yapılandırma çıktısı"],
    });
    await pub("rule", rule.id);

    const user = await ensureCredentialUser(db, { ...engineer, name: `E2E Mühendis ${run}` });
    await db.organization.create({
      data: {
        name: `E2E Kurum ${run}`,
        slug: `e2e-kurum-${run.toLowerCase()}`,
        profile: { create: { regulations: [reg.code] } },
        memberships: { create: { userId: user.id, role: "engineer" } },
      },
    });
  } finally {
    await db.$disconnect();
  }
});

test("engineer checks a switch operation, saves it, adds evidence and finds it in history", async ({
  page,
}) => {
  test.setTimeout(120_000);
  page.on("dialog", (d) => void d.accept());

  await page.goto("/kontrol");
  await expect(page).toHaveURL(/\/giris/);
  await page.getByLabel("E-posta").fill(engineer.email);
  await page.getByLabel("Parola").fill(engineer.password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByRole("heading", { name: "Ne yapacaksınız?" })).toBeVisible();

  // İşlem tek tıkla seçilir; cihaz başlığı altında listelenir.
  await page
    .getByTestId(`device-${code("SW")}`)
    .getByTestId(`operation-${code("PORT")}`)
    .click();
  await expect(page.getByRole("heading", { name: opName })).toBeVisible();

  // Zorunlu alan boşken tarayıcı formu göndermez; "Hayır" seçilir.
  await page.getByTestId("check-form").getByText("Hayır", { exact: true }).click();
  await page.getByRole("button", { name: "Sonucu göster" }).click();

  // Sonuç
  await expect(page.getByTestId("overall-status")).toHaveText("Koşullu Uygun");
  await expect(page.getByTestId("regulations")).toContainText("E2E-7");
  await expect(page.getByTestId("regulations")).toContainText("E2E port kimlik denetimi maddesi");
  await expect(page.getByTestId("list-todo")).toContainText("E2E: 802.1X'i etkinleştirin");
  await expect(page.getByTestId("list-dont")).toContainText("E2E: kimliksiz port açmayın");
  await expect(page.getByTestId("list-evidence")).toContainText("E2E: port yapılandırma çıktısı");
  await expect(page.getByTestId("rule-versions")).toContainText(`${code("R")} v1`);
  await expect(page.getByTestId("disclaimer")).toContainText("hukuki görüş değildir");

  // Kaydet
  await page.getByLabel(/Ticket no/).fill(ticket);
  await page.getByRole("button", { name: "Kontrolü kaydet" }).click();
  await expect(page.getByText("Kontrol kaydedildi.")).toBeVisible();
  await expect(page.getByTestId("check-status")).toHaveText("Planlandı");

  // Kanıt ekle + uygulandı
  const evidence = page.getByTestId("add-evidence");
  await evidence
    .getByRole("textbox", { name: "Açıklama" })
    .fill("E2E: show run çıktısı ticket'a eklendi");
  await evidence.getByRole("button", { name: "Kanıt ekle" }).click();
  await expect(page.getByTestId("evidence-item").first()).toContainText("E2E: show run çıktısı");

  // Dosya kanıtı: yükle, indir, içerik aynı olmalı.
  await evidence.getByLabel("Dosya", { exact: true }).check();
  await evidence.getByLabel(/Dosya \(en fazla 10 MB\)/).setInputFiles({
    name: "show-run-gi1-0-14.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("interface Gi1/0/14\n dot1x pae authenticator\n"),
  });
  await evidence.getByRole("button", { name: "Kanıt ekle" }).click();
  const fileLink = page.getByTestId("evidence-file");
  await expect(fileLink).toHaveText("show-run-gi1-0-14.txt");
  const download = await page.request.get((await fileLink.getAttribute("href"))!);
  expect(download.status()).toBe(200);
  expect(await download.text()).toContain("dot1x pae authenticator");
  expect(download.headers()["content-disposition"]).toContain("attachment");

  // İzin verilmeyen dosya türü reddedilir.
  await evidence.getByLabel("Dosya", { exact: true }).check();
  await evidence.getByLabel(/Dosya \(en fazla 10 MB\)/).setInputFiles({
    name: "zararli.exe",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("MZ"),
  });
  await evidence.getByRole("button", { name: "Kanıt ekle" }).click();
  await expect(evidence.getByRole("alert")).toContainText("bu dosya türü kabul edilmiyor");

  await page.getByRole("button", { name: "Uygulandı olarak işaretle" }).click();
  await expect(page.getByTestId("check-status")).toHaveText("Uygulandı");

  // Geçmiş: arama ve filtre
  await page.getByRole("link", { name: "Geçmiş", exact: true }).click();
  await page.getByPlaceholder("İşlem, ticket no veya kişi").fill(ticket);
  await page.getByText("Diğer filtreler").click();
  await page.getByLabel("Durum").selectOption("applied");
  await page.getByRole("button", { name: "Ara", exact: true }).click();
  const rows = page.getByTestId("history-row");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(opName);
  await expect(rows.first()).toContainText("Koşullu Uygun");
  await expect(rows.first()).toContainText("Uygulandı");

  await page.getByLabel("Durum").selectOption("cancelled");
  await page.getByRole("button", { name: "Ara", exact: true }).click();
  await expect(page.getByTestId("history-empty")).toBeVisible();
});
