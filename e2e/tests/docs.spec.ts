import { expect, test } from "@playwright/test";

import { login, PASSWORD, USERS } from "./helpers";

test("documentação exige login e volta para ela depois de entrar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Ler a documentação" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("Email").fill(USERS.developer.email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).toHaveURL(/\/docs$/);
  await expect(page.getByRole("heading", { name: "Documentação da API" })).toBeVisible();
});

test("navegação lateral leva à seção e as abas de linguagem ficam sincronizadas", async ({ page }) => {
  await login(page, USERS.developer);
  await page.getByRole("link", { name: "Documentação" }).first().click();
  await expect(page).toHaveURL(/\/docs$/);

  const nav = page.getByRole("navigation", { name: "Nesta página" });
  await nav.getByRole("link", { name: "Webhooks" }).click();
  await expect(page.getByRole("heading", { name: "Webhooks", level: 2 })).toBeInViewport();
  await expect(nav.getByRole("link", { name: "Webhooks" })).toHaveAttribute("data-active", "true");

  // Escolher Python em um exemplo troca todos os outros
  await page.getByRole("tab", { name: "Python" }).first().click();
  await expect(page.getByText("import requests").first()).toBeVisible();
  await nav.getByRole("link", { name: "Cobranças" }).click();
  await expect(page.getByRole("tab", { name: "Python", selected: true }).first()).toBeVisible();
});

test("exemplos usam o endereço real da API", async ({ page }) => {
  await login(page, USERS.developer);
  await page.goto("/docs");
  await expect(page.getByText(/^http:\/\/localhost:\d+\/api\/v1$/)).toBeVisible();
});
