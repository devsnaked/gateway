import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("admin vê os usuários semeados com papel e status", async ({ page }) => {
  await login(page, USERS.admin);
  await page.getByRole("link", { name: "Usuários", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Usuários" })).toBeVisible();
  for (const user of Object.values(USERS)) {
    await expect(page.getByRole("row").filter({ hasText: user.email })).toBeVisible();
  }
  await expect(page.getByRole("row").filter({ hasText: "Admin E2E" })).toContainText("Administrador da plataforma");
  await expect(page.getByRole("row").filter({ hasText: "Cliente E2E" })).toContainText("Loja E2E");
});

test("admin cria um usuário operador pelo Dialog", async ({ page }) => {
  const email = `operador-${Date.now()}@e2e.local`;

  await login(page, USERS.admin);
  await page.goto("/users");
  await page.getByRole("button", { name: "Novo usuário" }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: true }).fill("Operador Novo E2E");
  await dialog.getByLabel("Email", { exact: true }).fill(email);
  await dialog.getByLabel("Senha", { exact: true }).fill("senha-nova-123");
  await dialog.getByLabel("Papel", { exact: true }).click();
  await page.getByRole("option", { name: /Operador da plataforma/ }).click();
  await dialog.getByRole("button", { name: "Criar" }).click();

  await expect(page.getByText("Usuário criado")).toBeVisible();
  await expect(dialog).toBeHidden();
  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Operador da plataforma");
});

test("admin não vê as ações de desativar no próprio usuário", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/users");

  const own = page.getByRole("row").filter({ hasText: USERS.admin.email });
  await expect(own).toBeVisible();
  await expect(own.getByRole("switch")).toHaveCount(0);
  await expect(page.getByRole("row").filter({ hasText: USERS.operator.email }).getByRole("switch")).toBeVisible();
});

test("admin cria um papel customizado marcando permissões", async ({ page }) => {
  const name = `Suporte ${Date.now()}`;

  await login(page, USERS.admin);
  await page.getByRole("link", { name: "Papéis", exact: true }).click();
  await page.getByRole("button", { name: "Novo papel" }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: true }).fill(name);
  await dialog.getByLabel("Descrição", { exact: true }).fill("Atendimento aos clientes");
  await dialog.getByLabel("Cliente", { exact: true }).check();
  // Permissões fora do escopo de cliente nem aparecem
  await expect(dialog.getByLabel("Gerenciar provedores", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("Ver cobranças", { exact: true }).check();
  await dialog.getByLabel("Ver pagamentos", { exact: true }).check();
  await dialog.getByRole("button", { name: "Criar" }).click();

  await expect(page.getByText("Papel criado")).toBeVisible();
  const card = page.getByTestId(`role-${name}`);
  await expect(card).toBeVisible();
  await expect(card).toContainText("2 permissões");
  await expect(card.getByRole("button", { name: "Editar" })).toBeVisible();
});

test("papel de sistema não tem botão de editar", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/roles");

  const card = page.getByTestId("role-Administrador da plataforma");
  await expect(card.getByText("Sistema", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Editar" })).toHaveCount(0);

  await card.getByRole("button", { name: "Ver permissões" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Gerenciar papéis", { exact: true })).toBeChecked();
  await expect(dialog.getByLabel("Gerenciar papéis", { exact: true })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Salvar" })).toHaveCount(0);
});

test("operador vê os papéis sem o botão de criar", async ({ page }) => {
  await login(page, USERS.operator);
  await page.getByRole("link", { name: "Papéis", exact: true }).click();

  await expect(page.getByTestId("role-Operador da plataforma")).toBeVisible();
  await expect(page.getByRole("button", { name: "Novo papel" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Editar" })).toHaveCount(0);
});

test("cliente não vê o menu de usuários e papéis", async ({ page }) => {
  await login(page, USERS.merchant);

  await expect(page.getByRole("link", { name: "Usuários", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Papéis", exact: true })).toHaveCount(0);

  await page.goto("/users");
  await expect(page.getByText("Acesso negado")).toBeVisible();
});
