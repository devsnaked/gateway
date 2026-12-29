import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("developer cria uma chave, vê o segredo uma vez e a revoga", async ({ page }) => {
  const name = `Chave ${Date.now()}`;
  await login(page, USERS.developer);
  await page.locator('[data-sidebar="sidebar"]').getByRole("link", { name: "Chaves de API", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Chaves de API" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Chave E2E" })).toBeVisible();

  await page.getByRole("button", { name: "Nova chave" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Nome").fill(name);
  await form.getByRole("checkbox", { name: "Consultar cobranças" }).check();
  await form.getByRole("checkbox", { name: "Criar cobranças" }).check();
  await form.getByRole("button", { name: "Criar", exact: true }).click();

  const secretDialog = page.getByTestId("secret-dialog");
  await expect(secretDialog).toContainText("única vez");
  await expect(page.getByTestId("revealed-secret")).toHaveValue(/^gw_test_/);
  await secretDialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(secretDialog).toHaveCount(0);

  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText("Ativo");
  await row.getByRole("button", { name: "Revogar" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Revogar" }).click();

  await expect(row).toContainText("Revogada");
  await expect(row.getByRole("button", { name: "Revogar" })).toHaveCount(0);
});

test("developer vê endpoints e entregas com falha e cria um endpoint", async ({ page }) => {
  const url = `https://novo-${Date.now()}.e2e.local/hooks`;
  await login(page, USERS.developer);
  await page.locator('[data-sidebar="sidebar"]').getByRole("link", { name: "Webhooks", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Webhooks" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "https://loja.e2e.local/hooks" })).toBeVisible();
  await expect(page.getByText("x-gateway-signature").first()).toBeVisible();

  await page.getByRole("tab", { name: "Entregas" }).click();
  const failed = page.getByRole("row").filter({ hasText: "HTTP 500" }).first();
  await expect(failed).toContainText("Falhou");
  await expect(failed).toContainText("https://loja.e2e.local/hooks");
  await expect(failed.getByRole("button", { name: "Reenviar" })).toBeVisible();

  await page.getByRole("tab", { name: "Endpoints" }).click();
  await page.getByRole("button", { name: "Novo endpoint" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("URL", { exact: true }).fill(url);
  await form.getByRole("checkbox", { name: "Cobrança paga" }).check();
  await form.getByRole("button", { name: "Criar", exact: true }).click();

  await expect(page.getByTestId("revealed-secret")).toHaveValue(/^whsec_/);
  await page.getByTestId("secret-dialog").getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: url })).toBeVisible();
});

test("cliente sem permissão não vê Chaves de API nem Webhooks", async ({ page }) => {
  await login(page, USERS.merchant);

  const sidebar = page.locator('[data-sidebar="sidebar"]');
  await expect(sidebar.getByRole("link", { name: "Painel", exact: true })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Chaves de API", exact: true })).toHaveCount(0);
  await expect(sidebar.getByRole("link", { name: "Webhooks", exact: true })).toHaveCount(0);

  await page.goto("/api-keys");
  await expect(page.getByText("Acesso negado", { exact: true })).toBeVisible();
});
