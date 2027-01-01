import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3210);

/** Testa o mesmo servidor que vai para o Docker. Rode `pnpm build` antes. */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // Sem placa de vídeo, cada página 3D usa todos os núcleos que houver: com três ao mesmo tempo, uma deixa a outra sem processador.
  workers: 2,
  // As máquinas do CI não têm placa de vídeo: o 3D do treino de mira roda no processador, bem devagar.
  timeout: process.env.CI ? 100_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "celular", use: { ...devices["Pixel 7"] }, testMatch: /pages\.spec/ },
  ],
  webServer: [
    {
      command: "cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/ && node .next/standalone/server.js",
      env: { PORT: String(port) },
      port,
      reuseExistingServer: !process.env.CI,
    },
    // Os experimentos para dois aparelhos: o serviço de verdade, e um endereço só para ele e o site, como faz o nginx.
    {
      command: "node servico/encontro.ts",
      env: { PORT: "3004", STUN_PORTA: "0", ORIGENS: "http://localhost:3211", LIMITE_POR_ENDERECO: "200" },
      port: 3004,
      reuseExistingServer: !process.env.CI,
    },
    { command: "node servico/porta.ts", env: { PORT: "3211", SITE: String(port), ENCONTRO: "3004" }, port: 3211, reuseExistingServer: !process.env.CI },
  ],
});
