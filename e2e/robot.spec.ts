import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });

const bill = (page: Page, name: string) => page.getByRole("region", { name: "Faturas de hoje" }).getByRole("listitem").filter({ hasText: name });
const diary = (page: Page) => page.getByRole("region", { name: "Diário do robô" });

test("com o valor trocado, o robô espera a pessoa decidir e segue com as outras", async ({ page }) => {
  test.slow();
  await page.goto("/robos");
  await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
  await page.getByRole("button", { name: "Mudar o valor da fatura" }).click();
  await expect(page.getByRole("button", { name: "Valor trocado" })).toHaveAttribute("aria-disabled", "true");

  await expect(bill(page, "Energia")).toContainText("Precisa de você", { timeout: 20_000 });
  await expect(page.getByRole("status")).toContainText("O pedido diz R$ 1.284,90, e a fatura R$ 9.999,00.");
  await expect(bill(page, "Águas")).toContainText("Fazendo");

  await page.getByRole("button", { name: "Devolver: Energia Exemplo" }).click();
  await expect(bill(page, "Energia")).toContainText("Devolvida");
  await expect(page.getByRole("button", { name: "Pausar" })).toBeFocused();
});

test("sem energia, ele volta de onde parou; pausado, o relógio não anda", async ({ page }) => {
  test.slow();
  await page.goto("/robos");
  await expect(diary(page)).toContainText("Entro no portal.");
  await page.getByRole("button", { name: "Puxar da tomada" }).click();
  await expect(page.locator(".robot-desk")).toContainText("Parei em: baixar a fatura");
  await expect(diary(page)).toContainText("Voltei. Parei em: baixar a fatura.");

  await page.getByRole("button", { name: "Pausar" }).click();
  await expect(page.getByRole("button", { name: "Continuar" })).toBeVisible();
  const scene = await page.locator(".robot-desk").innerText();
  await page.waitForTimeout(1200);
  expect(await page.locator(".robot-desk").innerText()).toBe(scene);
});

test.describe("com movimento reduzido", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("o robô só trabalha quando a pessoa manda", async ({ page }) => {
    await page.goto("/robos");
    await expect(page.getByRole("status")).toHaveText("Aperte Começar para ver o robô trabalhar.");
    await page.waitForTimeout(600);
    await expect(diary(page).getByRole("listitem")).toHaveCount(0);
    await page.getByRole("button", { name: "Começar" }).click();
    await expect(diary(page)).toContainText("Baixei a fatura de Energia Exemplo.");
  });

  test("o cartão mostra a nota já gravada", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-morph=robots]").getByText("Nota 4817 gravada")).toBeVisible();
  });
});
