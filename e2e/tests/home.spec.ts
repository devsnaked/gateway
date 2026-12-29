import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("home pública apresenta o gateway e leva ao login", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Um gateway Pix, todos os seus provedores");
  await expect(page.getByRole("heading", { name: "Tudo o que um gateway de pagamentos precisa" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver a documentação da API" })).toHaveAttribute("href", "/api/v1/docs");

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

test("exemplos de API em abas e troca de idioma na home", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Pagamento" }).click();
  await expect(page.getByText("/api/v1/payouts")).toBeVisible();

  await page.getByTestId("home-preferences").click();
  await page.getByTestId("language-menu").click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("One Pix gateway, all your providers");
});
