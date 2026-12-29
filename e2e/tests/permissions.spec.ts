import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("usuário de cliente só vê o menu permitido ao papel", async ({ page }) => {
  await login(page, USERS.merchant);

  const sidebar = page.locator('[data-sidebar="sidebar"]');
  for (const visible of ["Painel", "Cobranças", "Pagamentos", "Clientes"]) {
    await expect(sidebar.getByRole("link", { name: visible, exact: true })).toBeVisible();
  }
  for (const hidden of ["Provedores", "Usuários", "Papéis", "Chaves de API", "Webhooks"]) {
    await expect(sidebar.getByRole("link", { name: hidden, exact: true })).toHaveCount(0);
  }
});

test("operador da plataforma vê o escopo e o papel no menu do usuário", async ({ page }) => {
  await login(page, USERS.operator);

  await page.getByTestId("user-menu").click();
  await expect(page.getByRole("menu")).toContainText("Operador da plataforma");
  await expect(page.getByRole("menu")).toContainText("Plataforma");
});
