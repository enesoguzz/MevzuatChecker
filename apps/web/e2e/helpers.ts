import { expect, type Page } from "@playwright/test";
import { E2E_ADMIN } from "./global-setup";

export async function signIn(page: Page, target = "/admin") {
  await page.goto(target);
  await expect(page).toHaveURL(/\/giris/);
  await page.getByLabel("E-posta").fill(E2E_ADMIN.email);
  await page.getByLabel("Parola").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByRole("heading", { name: "Özet" })).toBeVisible();
}
