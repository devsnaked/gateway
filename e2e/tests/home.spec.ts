import { expect, test } from "@playwright/test";

import { login, USERS } from "./helpers";

test("home pública mostra o mapa ao vivo e leva ao login", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Receba e pague com Pix por uma única API");
  await expect(page.getByRole("img", { name: /Mapa-múndi/ })).toBeVisible();
  await expect(page.getByText(/multi-provedor|provedores/i)).toHaveCount(0);

  // o contador sobe sozinho conforme chegam transações (mockadas por enquanto); o texto legível fica no sr-only
  const total = page.getByTestId("live-total").locator(".sr-only");
  await expect(total).toHaveText(/^R\$\s?[\d.]+,\d{2}$/);
  const first = await total.textContent();
  await expect(total).not.toHaveText(first ?? "", { timeout: 10_000 });

  // cada transação em fluxo abre um tooltip de intent no mapa (+ recebido, − enviado) que termina em um resultado
  const intent = page.getByTestId("live-map").getByText(/^[+−]R\$/).first();
  await expect(intent).toBeVisible();
  await expect(page.getByTestId("live-map").getByText(/^(Pago|Enviado|Recusado)$/).first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("live-charges-rate").locator(".sr-only")).toHaveText(/^\d+,\d$/);
  await expect(page.getByTestId("live-metrics").locator("dt")).toHaveCount(8);

  // uma seção só, sem rolagem
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);

  await page.getByTestId("home-panel-link").click();
  await expect(page).toHaveURL(/\/login$/);
});

test("clicar num continente aproxima o mapa e Esc volta ao mundo", async ({ page }) => {
  await page.goto("/");
  const map = page.getByTestId("live-map");
  await expect(map).toBeVisible();

  // um pino no sul do Brasil (fora do painel do total, que fica no centro): o clique sobe até o mapa e aproxima a
  // América do Sul (força: os pinos balançam com as ondas e nunca ficam "parados" para o Playwright)
  await page.getByRole("button", { name: /^Pampa Shop/ }).click({ force: true });
  const back = page.getByRole("button", { name: /Ver o mundo/ });
  await expect(back).toContainText("América do Sul");
  await expect(map).toHaveCSS("transform", /matrix\((?!1, 0, 0, 1, 0, 0\))/);

  await page.keyboard.press("Escape");
  await expect(back).toHaveCount(0);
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

  await page.getByTestId("language-menu").click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Collect and pay with Pix through a single API", {
    timeout: 10_000,
  });
});
