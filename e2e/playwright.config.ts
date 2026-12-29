import { defineConfig, devices } from "@playwright/test";

const PORT = 4020;

/**
 * E2E do painel contra um servidor Phoenix real, num banco isolado
 * (gateway_e2e) recriado e semeado a cada execução por priv/repo/e2e_seeds.exs.
 * Requer o Postgres do docker-compose no ar.
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "pt-BR",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "mix ash.setup --quiet && mix run --no-halt priv/repo/e2e_seeds.exs",
    cwd: "..",
    url: `http://localhost:${PORT}/api/health`,
    env: { PORT: String(PORT), DB_NAME: "gateway_e2e", MIX_ENV: "dev" },
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "pipe",
  },
});
