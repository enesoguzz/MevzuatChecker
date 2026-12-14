import { expect, test } from "@playwright/test";

test("ana sayfa Türkçe açılıyor", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("UyumKontrol");
  await expect(page.getByText("hukuki görüş değildir")).toBeVisible();
});

test("İngilizce yerelleştirme altyapısı çalışıyor", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByText("not legal advice")).toBeVisible();
});

test("health endpoint veritabanını ve pgvector'ü doğruluyor", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ status: "ok", db: { ok: true, vectorExtension: true } });
});
