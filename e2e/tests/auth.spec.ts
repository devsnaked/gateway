import { expect, test } from "@playwright/test";

import { login, PASSWORD, USERS } from "./helpers";

test("página protegida leva ao login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
});

test("senha errada mostra o erro do backend e mantém o email", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(USERS.admin.email);
  await page.getByLabel("Senha").fill("senha-errada");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByText("Email ou senha inválidos")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(USERS.admin.email);
  await expect(page.getByLabel("Senha")).toHaveValue("");
});

test("login, navegação lateral e logout", async ({ page }) => {
  await login(page, USERS.admin);

  const sidebar = page.locator('[data-sidebar="sidebar"]');
  for (const item of ["Painel", "Cobranças", "Pagamentos", "Clientes", "Provedores", "Usuários", "Papéis"]) {
    await expect(sidebar.getByRole("link", { name: item, exact: true })).toBeVisible();
  }

  await page.getByTestId("user-menu").click();
  await page.getByTestId("logout").click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("depois do login volta para a página pedida", async ({ page }) => {
  await page.goto("/dashboard?aba=1");
  await page.getByLabel("Email").fill(USERS.operator.email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).toHaveURL(/\/dashboard\?aba=1$/);
});
