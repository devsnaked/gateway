import { expect, type Page } from "@playwright/test";

export const PASSWORD = "senha-e2e-123";

export const USERS = {
  admin: { email: "admin@e2e.local", name: "Admin E2E" },
  operator: { email: "operador@e2e.local", name: "Operador E2E" },
  merchant: { email: "cliente@e2e.local", name: "Cliente E2E" },
  developer: { email: "dev@e2e.local", name: "Dev E2E" },
} as const;

/** Faz login pela tela e espera o painel. */
export async function login(page: Page, user: (typeof USERS)[keyof typeof USERS]) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  // o primeiro acesso do servidor de dev ainda pode estar compilando
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByTestId("welcome")).toContainText(user.name);
}

/** Abre o menu do usuário e escolhe uma opção de idioma. */
export async function chooseLanguage(page: Page, language: "English" | "Português (Brasil)") {
  await page.getByTestId("user-menu").click();
  await page.getByTestId("language-menu").click();
  await page.getByRole("menuitemradio", { name: language }).click();
}
