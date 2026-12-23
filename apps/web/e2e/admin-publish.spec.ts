import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * Faz 1 kabul kriteri: Admin panelden yeni bir işlem ve kural tanımlanıp yayımlanabiliyor;
 * yalnızca published içerik son kullanıcıya görünüyor.
 */

const run = Date.now().toString(36).toUpperCase();
const code = (s: string) => `E2E-${run}-${s}`;

/** draft → reviewed → published */
async function publish(page: Page) {
  const wf = page.getByTestId("workflow");
  await wf.getByRole("button", { name: "İncelendi olarak işaretle" }).click();
  await expect(wf.locator("[data-status=reviewed]")).toBeVisible();
  await wf.getByRole("button", { name: "Yayımla" }).click();
  await expect(wf.locator("[data-status=published]")).toBeVisible();
}

test("admin defines and publishes an operation and rule; only published content is visible", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);

  // Cihaz tipi
  await page.goto("/admin/cihaz-tipleri/yeni");
  await page.getByLabel("Kod").fill(code("DT"));
  await page.getByLabel("Ad").fill(`E2E Cihaz ${run}`);
  await page.getByRole("button", { name: "Oluştur" }).click();
  await expect(page.getByRole("heading", { name: `E2E Cihaz ${run}` })).toBeVisible();
  await publish(page);

  // PLACEHOLDER içeren içerik incelenebilir ama yayımlanamaz.
  await page.goto("/admin/kontroller/yeni");
  await page.getByLabel("Kod").fill(code("PH"));
  await page.getByLabel("Kategori").fill("Erişim");
  await page.getByLabel("Başlık").fill("E2E taslak kontrol");
  await page.getByLabel("Açıklama").fill("PLACEHOLDER");
  await page.getByRole("button", { name: "Oluştur" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(code("PH")) })).toBeVisible();
  const phWf = page.getByTestId("workflow");
  await phWf.getByRole("button", { name: "İncelendi olarak işaretle" }).click();
  await expect(phWf.locator("[data-status=reviewed]")).toBeVisible();
  await phWf.getByRole("button", { name: "Yayımla" }).click();
  await expect(phWf.getByRole("alert")).toContainText("PLACEHOLDER içeren içerik yayımlanamaz");
  await expect(phWf.getByRole("alert")).toContainText("Açıklama");
  await expect(phWf.locator("[data-status=reviewed]")).toBeVisible();

  // Kontrol
  await page.goto("/admin/kontroller/yeni");
  await page.getByLabel("Kod").fill(code("CTL"));
  await page.getByLabel("Kategori").fill("Erişim");
  await page.getByLabel("Başlık").fill("E2E test kontrolü");
  await page.getByLabel("Açıklama").fill("E2E test");
  await page.getByRole("button", { name: "Oluştur" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(code("CTL")) })).toBeVisible();
  await publish(page);

  // Yayımlanacak işlem + parametre
  await page.goto("/admin/islemler/yeni");
  await page.getByLabel("Kod").fill(code("OP"));
  await page.getByLabel("Ad").fill(`E2E yayımlanan işlem ${run}`);
  await page.getByLabel("Cihaz tipi").selectOption({ label: `E2E Cihaz ${run}` });
  await page.getByRole("button", { name: "Oluştur" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(code("OP")) })).toBeVisible();
  const opUrl = page.url();

  const pf = page.getByTestId("parameter-form");
  await pf.getByLabel("Anahtar").fill("source");
  await pf.getByLabel("Etiket").fill("Kaynak");
  await pf.getByLabel("Tip").selectOption("enum");
  await pf.getByLabel("Seçenekler").fill("internal|İç ağ\nwan|WAN");
  await pf.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByRole("cell", { name: "internal, wan" })).toBeVisible();
  await publish(page);

  // Kural
  await page.getByRole("link", { name: "Yeni kural" }).click();
  await page.getByLabel("Kural anahtarı").fill(code("R"));
  await page.getByLabel("Kontrol").selectOption({ label: `${code("CTL")} — E2E test kontrolü` });
  await page.getByLabel("Sonuç").selectOption("risky");
  await page
    .getByLabel("Koşullar (JSON)")
    .fill('{"field": "params.source", "op": "eq", "value": "wan"}');
  await page.getByLabel("Yapılması gerekenler").fill("E2E test");
  await page.getByRole("button", { name: "Oluştur" }).click();
  await expect(page.getByRole("heading", { name: `${code("R")} · v1` })).toBeVisible();
  await publish(page);
  await expect(page.getByText("Değişiklik için yeni sürüm açın")).toBeVisible();

  // Taslakta kalan ikinci işlem
  await page.goto("/admin/islemler/yeni");
  await page.getByLabel("Kod").fill(code("DRAFT"));
  await page.getByLabel("Ad").fill(`E2E taslak işlem ${run}`);
  await page.getByLabel("Cihaz tipi").selectOption({ label: `E2E Cihaz ${run}` });
  await page.getByRole("button", { name: "Oluştur" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(code("DRAFT")) })).toBeVisible();

  // Son kullanıcı kataloğu
  await page.goto("/islemler");
  const published = page.getByTestId(`operation-${code("OP")}`);
  await expect(published).toBeVisible();
  await expect(published).toContainText("1 yayımlanmış kural");
  await expect(published).toContainText("Kaynak");
  await expect(page.getByTestId(`operation-${code("DRAFT")}`)).toHaveCount(0);

  // Yayımlanmış işlem düzenlenince tekrar taslağa düşer ve katalogdan çıkar.
  await page.goto(opUrl);
  await page.getByLabel("Ad").first().fill(`E2E yayımlanan işlem ${run} (düzenlendi)`);
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await expect(page.getByTestId("workflow").locator("[data-status=draft]")).toBeVisible();
  await page.goto("/islemler");
  await expect(page.getByTestId(`operation-${code("OP")}`)).toHaveCount(0);

  // Değişiklik geçmişi
  await page.goto("/admin/gecmis");
  await expect(page.getByRole("cell", { name: "Durum değişikliği" }).first()).toBeVisible();
});

test("unauthenticated users cannot reach the admin panel", async ({ page }) => {
  await page.goto("/admin/kurallar");
  await expect(page).toHaveURL(/\/giris/);
});
