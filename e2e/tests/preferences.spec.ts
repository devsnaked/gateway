import { expect, test } from "@playwright/test";

import { chooseLanguage, login, USERS } from "./helpers";

test("troca de idioma traduz o painel e as mensagens do backend e persiste", async ({ page }) => {
  await login(page, USERS.admin);

  await chooseLanguage(page, "English");
  await expect(page.getByTestId("welcome")).toHaveText(`Hello, ${USERS.admin.name}`);
  await expect(page.getByRole("link", { name: "Charges" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.reload();
  await expect(page.getByTestId("welcome")).toHaveText(`Hello, ${USERS.admin.name}`);

  await page.getByTestId("user-menu").click();
  await page.getByTestId("logout").click();
  await page.getByLabel("Email").fill(USERS.admin.email);
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Invalid email or password")).toBeVisible();
});

test("idioma pode ser trocado na tela de login", async ({ page }) => {
  await page.goto("/login");
  await page.getByTestId("guest-preferences").click();
  await page.getByTestId("language-menu").click();
  await page.getByRole("menuitemradio", { name: "English" }).click();

  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("tema escuro é aplicado e lembrado", async ({ page }) => {
  await login(page, USERS.admin);

  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem", { name: "Tema" }).click();
  await page.getByRole("menuitemradio", { name: "Escuro" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
