import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3210);

/** Testa o mesmo servidor que vai para o Docker. Rode `pnpm build` antes. */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 3,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "celular", use: { ...devices["Pixel 7"] }, testMatch: /pages\.spec/ },
  ],
  webServer: {
    command: "cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/ && node .next/standalone/server.js",
    env: { PORT: String(port) },
    port,
    reuseExistingServer: !process.env.CI,
  },
});
