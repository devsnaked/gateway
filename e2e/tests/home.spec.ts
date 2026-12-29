import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("home pública apresenta o gateway e leva ao login", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Receba e pague com Pix por uma única API");
  await expect(page.getByRole("heading", { name: "Webhooks assinados" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Painel do gateway/ })).toBeVisible();
  await expect(page.getByText(/multi-provedor|provedores/i)).toHaveCount(0);

  await page.getByTestId("home-panel-link").click();
  await expect(page).toHaveURL(/\/login$/);
});

test("com sessão, a home oferece ir para o painel", async ({ page }) => {
  await login(page, USERS.operator);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/");
  await expect(page.getByTestId("home-panel-link")).toHaveText("Ir para o painel");
  await page.getByTestId("home-panel-link").click();
  await expect(page.getByTestId("welcome")).toBeVisible();
});

test("troca de idioma na home", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Receba e pague com Pix por uma única API");

  await page.getByTestId("home-preferences").click();
  await page.getByTestId("language-menu").click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Collect and pay with Pix through a single API", {
    timeout: 10_000,
  });
});
