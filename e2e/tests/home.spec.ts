import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("home pública mostra o mapa ao vivo e leva ao login", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Receba e pague com Pix por uma única API");
  await expect(page.getByRole("img", { name: /Mapa-múndi/ })).toBeVisible();
  await expect(page.getByText(/multi-provedor|provedores/i)).toHaveCount(0);

  // o contador sobe sozinho conforme chegam transações (mockadas por enquanto)
  const total = page.getByTestId("live-total");
  const first = await total.textContent();
  await expect(total).not.toHaveText(first ?? "");
  await expect(total).toHaveText(/^R\$\s?[\d.]+,\d{2}$/);

  // a transação em destaque abre um tooltip no mapa: Pix recebido com +, enviado com −
  await expect(page.getByRole("tooltip")).toContainText(/Pix recebido · \+R\$|Pix enviado · −R\$/);
  await expect(page.getByTestId("live-charges-rate")).toHaveText(/^\d+,\d$/);

  // uma seção só, sem rolagem
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);

  await page.getByTestId("home-panel-link").click();
  await expect(page).toHaveURL(/\/login$/);
});

test("com sessão, a home oferece ir para o painel", async ({ page }) => {
  await login(page, USERS.operator);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/");
  await expect(page.getByTestId("home-panel-link")).toHaveText("Ir para o painel");
  await page.getByTestId("home-panel-link").click();
  await expect(page.getByTestId("welcome")).toBeVisible();
});

test("troca de idioma na home", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Receba e pague com Pix por uma única API");

  await page.getByTestId("home-preferences").click();
  await page.getByTestId("language-menu").click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Collect and pay with Pix through a single API", {
    timeout: 10_000,
  });
});
