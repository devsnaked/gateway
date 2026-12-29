import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

/** CPF válido e diferente a cada execução (documento é único). */
function randomCpf() {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (const length of [9, 10]) {
    const sum = digits.slice(0, length).reduce((acc, digit, index) => acc + digit * (length + 1 - index), 0);
    const rest = sum % 11;
    digits.push(rest < 2 ? 0 : 11 - rest);
  }
  return digits.join("");
}

test("admin cadastra cliente pelo Dialog e o vê na lista", async ({ page }) => {
  const name = `Loja Playwright ${Date.now()}`;

  await login(page, USERS.admin);
  await page.getByRole("link", { name: "Clientes", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Clientes" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "loja@e2e.local" })).toBeVisible();

  await page.getByRole("button", { name: "Novo cliente" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome").fill(name);
  await dialog.getByLabel("CPF/CNPJ").fill(randomCpf());
  await dialog.getByLabel("Email").fill(`playwright-${Date.now()}@e2e.local`);
  await dialog.getByRole("button", { name: "Criar" }).click();

  await expect(page.getByText("Cliente criado")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("row").filter({ hasText: name })).toBeVisible();
});

test("admin vê as rotas do cliente para os dois métodos", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/merchants");

  // "Outra Loja E2E" também contém "Loja E2E": acha a linha pelo email.
  await page.getByRole("row").filter({ hasText: "loja@e2e.local" }).click();
  await expect(page.getByRole("heading", { name: "Loja E2E" })).toBeVisible();
  await expect(page.getByText("11.222.333/0001-81")).toBeVisible();

  const routes = page.getByTestId("merchant-routes");
  await expect(routes.getByRole("tab", { name: "Cobranças (Pix in)" })).toHaveAttribute("data-state", "active");
  await expect(routes.getByRole("row").filter({ hasText: "BrasilCash Sandbox E2E" })).toBeVisible();

  await routes.getByRole("tab", { name: "Pagamentos (Pix out)" }).click();
  await expect(routes.getByRole("row").filter({ hasText: "BrasilCash Sandbox E2E" })).toBeVisible();
  await expect(routes.getByRole("button", { name: "Adicionar rota" })).toBeVisible();
});

test("cliente abre /merchants e cai no próprio detalhe, sem rotas", async ({ page }) => {
  await login(page, USERS.merchant);
  await page.goto("/merchants");

  await expect(page).toHaveURL(/\/merchants\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Loja E2E" })).toBeVisible();
  await expect(page.getByText("loja@e2e.local")).toBeVisible();
  await expect(page.getByTestId("merchant-routes")).toHaveCount(0);
  await expect(page.getByText("Rotas de processamento")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Editar" })).toHaveCount(0);
});
