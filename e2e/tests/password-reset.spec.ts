import { expect, test, type APIRequestContext } from "@playwright/test";

import { PASSWORD } from "./helpers";

// Usuário próprio deste teste (priv/repo/e2e_seeds.exs): a senha dele muda aqui.
const USER = { email: "reset@e2e.local", name: "Reset E2E" };
const NEW_PASSWORD = "senha-nova-e2e-456";

interface MailboxEmail {
  to: string[];
  subject: string;
  text_body: string;
}

/** Último link de recuperação enviado para `email` na caixa local do dev (/dev/mailbox). */
async function resetLink(request: APIRequestContext, email: string) {
  const response = await request.get("/dev/mailbox/json");
  expect(response.ok()).toBeTruthy();
  const { data } = (await response.json()) as { data: MailboxEmail[] };
  const message = data.find((item) => item.to.some((to) => to.includes(email)));
  const link = message?.text_body.match(/https?:\/\/\S+\/reset-password\/\S+/)?.[0];
  expect(link, `email de recuperação para ${email}`).toBeTruthy();
  return new URL(link!).pathname;
}

test("recupera a senha pelo link do email e entra com a senha nova", async ({ page, request }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Esqueci minha senha" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByRole("heading", { name: "Esqueci minha senha" })).toBeVisible();
  await page.getByLabel("Email").fill(USER.email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByText("Se o email existir, enviamos um link")).toBeVisible();

  const path = await resetLink(request, USER.email);

  await page.goto(path);
  await expect(page.getByRole("heading", { name: "Definir senha nova" })).toBeVisible();
  await page.getByLabel("Senha nova", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirme a senha nova").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(page).toHaveURL(/\/login$/);

  // a senha antiga não vale mais
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Email ou senha inválidos")).toBeVisible();

  await page.getByLabel("Senha").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByTestId("welcome")).toContainText(USER.name);

  // o link é de uso único
  await page.getByTestId("user-menu").click();
  await page.getByTestId("logout").click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(path);
  await page.getByLabel("Senha nova", { exact: true }).fill("mais-uma-senha-789");
  await page.getByLabel("Confirme a senha nova").fill("mais-uma-senha-789");
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(page.getByText("Este link é inválido ou expirou")).toBeVisible();
});

test("email desconhecido recebe a mesma resposta", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("ninguem@e2e.local");
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByText("Se o email existir, enviamos um link")).toBeVisible();
});
