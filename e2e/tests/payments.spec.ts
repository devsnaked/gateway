import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("dashboard mostra indicadores e últimas operações do cliente", async ({ page }) => {
  await login(page, USERS.merchant);

  await expect(page.getByTestId("stat-Cobranças pagas")).toHaveText("R$ 25,90");
  await expect(page.getByTestId("stat-Pagamentos concluídos")).toHaveText("R$ 100,00");
  await expect(page.getByText("Últimas cobranças")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Outra Loja E2E" })).toHaveCount(0);
});

test("lista de cobranças carrega async, filtra por status e abre o detalhe", async ({ page }) => {
  await login(page, USERS.admin);
  await page.getByRole("link", { name: "Cobranças", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Cobranças" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-1" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "pedido-outra-1" })).toBeVisible();

  await page.getByTestId("filter-status").click();
  await page.getByRole("option", { name: "Falhou" }).click();
  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-3" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-1" })).toHaveCount(0);
  await expect(page).toHaveURL(/status=failed/);

  await page.getByRole("row").filter({ hasText: "pedido-e2e-3" }).click();
  await expect(page).toHaveURL(/\/charges\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Cobrança", exact: true })).toBeVisible();
  await expect(page.getByText("pedido-e2e-3", { exact: true })).toBeVisible();
  await expect(page.getByText("BrasilCash Sandbox E2E · Sandbox")).toBeVisible();
});

test("cliente só vê as próprias cobranças e não vê o provedor", async ({ page }) => {
  await login(page, USERS.merchant);
  await page.goto("/charges");

  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-1" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "pedido-outra-1" })).toHaveCount(0);

  await page.getByRole("row").filter({ hasText: "pedido-e2e-1" }).click();
  await expect(page.getByText("pedido-e2e-1", { exact: true })).toBeVisible();
  await expect(page.getByText("BrasilCash Sandbox E2E")).toHaveCount(0);
});

test("pagamentos listados com chave e status", async ({ page }) => {
  await login(page, USERS.merchant);
  await page.getByRole("link", { name: "Pagamentos", exact: true }).click();

  await expect(page.getByRole("row").filter({ hasText: "Concluído" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Processando" })).toBeVisible();
});
