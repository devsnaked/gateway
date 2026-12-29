import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("busca em cobranças filtra no servidor, vai para a URL e limpar volta a lista", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/charges");
  // a primeira visita do servidor de dev ainda pode estar compilando os assets
  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-1" })).toBeVisible({ timeout: 15_000 });

  const search = page.getByTestId("list-search");
  await expect(search).toHaveAttribute("placeholder", "Buscar por referência, txid, cliente…");
  await search.fill("pedido-e2e-2");

  await expect(page).toHaveURL(/[?&]q=pedido-e2e-2/);
  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-2" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-1" })).toHaveCount(0);
  await expect(page.getByRole("row").filter({ hasText: "pedido-outra-1" })).toHaveCount(0);

  // o termo sobrevive ao recarregar a página
  await page.reload();
  await expect(page.getByTestId("list-search")).toHaveValue("pedido-e2e-2");
  // espera a lista (deferred) chegar antes de limpar
  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-2" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-1" })).toHaveCount(0);

  await page.getByRole("button", { name: "Limpar busca" }).click();
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect(page.getByTestId("list-search")).toHaveValue("");
  await expect(page.getByRole("row").filter({ hasText: "pedido-e2e-1" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "pedido-outra-1" })).toBeVisible();
});

test("cliente buscando o nome de outro cliente não vê nada dele", async ({ page }) => {
  await login(page, USERS.merchant);
  await page.goto("/charges?q=Outra%20Loja");

  await expect(page.getByTestId("list-search")).toHaveValue("Outra Loja");
  await expect(page.getByText("Nenhum resultado.")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "pedido-outra-1" })).toHaveCount(0);
});

test("busca em clientes por nome e Esc limpa", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/merchants");
  await expect(page.getByRole("row").filter({ hasText: "Outra Loja E2E" })).toBeVisible();

  const search = page.getByTestId("list-search");
  await search.fill("outra");
  await expect(page).toHaveURL(/[?&]q=outra/);
  await expect(page.getByRole("row").filter({ hasText: "Outra Loja E2E" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "loja@e2e.local" })).toHaveCount(0);

  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect(page.getByRole("row").filter({ hasText: "loja@e2e.local" })).toBeVisible();
});

test("busca em usuários por email", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/users");
  await expect(page.getByRole("row").filter({ hasText: USERS.developer.email })).toBeVisible();

  await page.getByTestId("list-search").fill("operador@");
  await expect(page).toHaveURL(/[?&]q=operador%40/);
  await expect(page.getByRole("row").filter({ hasText: USERS.operator.email })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: USERS.developer.email })).toHaveCount(0);
});
