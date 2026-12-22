import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

/** Faz 3: admin kurum açar, profil ve kullanıcı ekler; kullanıcı girip kendi kurumunu görür. */

const run = Date.now().toString(36);
const orgName = `E2E Kurum Yönetimi ${run}`;
const user = { email: `e2e-yeni-${run}@uyumkontrol.local`, password: "e2e-gecici-parola-123" };

test("admin creates an organization and a user who can then sign in to it", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await page.getByRole("link", { name: "Kurumlar" }).click();
  await page.getByRole("link", { name: "Yeni kurum" }).click();

  const form = page.getByTestId("org-form");
  await form.getByLabel("Kurum adı").fill(orgName);
  await form.getByLabel("Kısa ad").fill(`e2e-kurum-${run}`);
  await form.getByLabel("Sektör", { exact: true }).fill("Enerji");
  await form.getByLabel("Kritik altyapı işletmecisi").check();
  await form.getByRole("button", { name: "Oluştur" }).click();
  await expect(page.getByRole("heading", { name: orgName })).toBeVisible();

  const add = page.getByTestId("add-member");
  await add.getByLabel("Ad soyad").fill("E2E Yeni Mühendis");
  await add.getByLabel("E-posta").fill(user.email);
  await add.getByLabel("Geçici parola").fill(user.password);
  await add.getByRole("button", { name: "Kullanıcı ekle" }).click();
  await expect(page.getByTestId("members")).toContainText(user.email);

  // Aynı e-posta ikinci kez eklenemez.
  await add.getByLabel("Ad soyad").fill("E2E Yeni Mühendis");
  await add.getByLabel("E-posta").fill(user.email);
  await add.getByRole("button", { name: "Kullanıcı ekle" }).click();
  await expect(add.getByRole("alert")).toBeVisible();

  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await p2.goto("/kontrol");
  await p2.getByLabel("E-posta").fill(user.email);
  await p2.getByLabel("Parola").fill(user.password);
  await p2.getByRole("button", { name: "Giriş yap" }).click();
  await expect(p2.getByTestId("org-name")).toHaveText(orgName);
  await expect(p2.getByRole("link", { name: "Yönetim" })).toHaveCount(0);
  await ctx.close();
});
