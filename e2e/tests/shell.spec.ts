import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("Ctrl+K navega para uma página permitida", async ({ page }) => {
  await login(page, USERS.admin);

  await page.keyboard.press("Control+k");
  const input = page.getByPlaceholder("Ir para uma página ou ação...");
  await expect(input).toBeVisible();
  await input.fill("provedores");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/providers$/);
  await expect(page.getByRole("heading", { name: "Provedores" })).toBeVisible();
});

test("a busca só oferece páginas que o papel pode ver", async ({ page }) => {
  await login(page, USERS.merchant);

  await page.getByTestId("command-menu-trigger").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("option", { name: "Cobranças" })).toBeVisible();
  await expect(dialog.getByRole("option", { name: "Provedores" })).toHaveCount(0);
  await expect(dialog.getByRole("option", { name: "Usuários" })).toHaveCount(0);
});

test("breadcrumb mostra seção, página e detalhe", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/charges");
  const crumbs = page.getByRole("navigation", { name: "breadcrumb" });
  await expect(crumbs).toContainText("Operações");
  await expect(crumbs).toContainText("Cobranças");

  await page.getByRole("row").filter({ hasText: "pedido-e2e-1" }).click();
  await expect(crumbs).toContainText("Detalhes");
  await crumbs.getByRole("link", { name: "Cobranças" }).click();
  await expect(page).toHaveURL(/\/charges$/);
});

test("botão de tema alterna claro e escuro", async ({ page }) => {
  await login(page, USERS.admin);
  const html = page.locator("html");
  const wasDark = await html.evaluate((el) => el.classList.contains("dark"));

  await page.getByTestId("theme-toggle").click();
  await expect(html).toHaveClass(wasDark ? /^(?!.*dark)/ : /dark/);
});

test("dashboard mostra o gráfico de volume", async ({ page }) => {
  await login(page, USERS.merchant);
  await expect(page.getByText("Volume diário")).toBeVisible();
  await expect(page.getByTestId("volume-chart")).toBeVisible();
});
