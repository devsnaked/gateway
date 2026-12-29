import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

// "Testar conexão" fica fora do E2E: chamaria a BrasilCash de verdade.

test("admin vê o provedor e o detalhe sem os segredos", async ({ page }) => {
  await login(page, USERS.admin);
  await page.getByRole("link", { name: "Provedores", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Provedores" })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: "BrasilCash Sandbox E2E" });
  await expect(row).toBeVisible();
  await expect(row.getByText("Sandbox", { exact: true })).toBeVisible();

  await row.click();
  await expect(page.getByRole("heading", { name: "BrasilCash Sandbox E2E" })).toBeVisible();
  await expect(page.getByTestId("credential-client_id")).toHaveText("e2e-client");
  await expect(page.getByTestId("credential-client_secret")).toHaveText("••••••");
  await expect(page.getByText("e2e-secret")).toHaveCount(0);
  // Loja E2E usa o provedor para cobranças e pagamentos (duas rotas).
  await expect(page.getByRole("link", { name: "Loja E2E", exact: true })).toHaveCount(2);
});

test("admin cria um provedor pelo dialog", async ({ page }) => {
  const name = `Provedor E2E ${Date.now()}`;

  await login(page, USERS.admin);
  await page.goto("/providers");
  await page.getByRole("button", { name: "Novo provedor" }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome").fill(name);
  await dialog.getByLabel("Produção").check();
  await dialog.getByLabel("Client ID").fill("cid-novo");
  await dialog.getByLabel("Client secret").fill("segredo-novo");
  await dialog.getByLabel("Usuário da API").fill("usuario-novo");
  await dialog.getByLabel("Senha da API").fill("senha-nova");
  await dialog.getByLabel("Segredo do webhook").fill("whsec_novo");
  await dialog.getByLabel("Chave Pix da conta").fill("11222333000181");
  await dialog.getByRole("button", { name: "Criar" }).click();

  await expect(page.getByText("Provedor criado")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(row.getByText("Produção", { exact: true })).toBeVisible();
});

test("operador vê a lista mas não pode criar", async ({ page }) => {
  await login(page, USERS.operator);
  await page.goto("/providers");

  await expect(page.getByRole("row").filter({ hasText: "BrasilCash Sandbox E2E" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Novo provedor" })).toHaveCount(0);
});
