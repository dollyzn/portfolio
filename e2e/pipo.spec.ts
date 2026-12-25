import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });

test("na home, o Pipo anda, para na pausa e segue depois", async ({ page }) => {
  await page.goto("/");
  const panel = page.getByRole("tabpanel", { name: "Pipo" });
  await expect(panel.getByText("Por que o pastel de queijo esgotou?", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Pausar animações" }).click();
  await page.waitForTimeout(4000);
  await expect(panel.getByText("Por que o pastel de queijo esgotou?", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ligar animações" }).click();
  await expect(panel.getByText("Acabou o queijo. Chegou compra?")).toBeVisible({ timeout: 15_000 });
});

test("a loja só muda depois do Aprovar", async ({ page }) => {
  test.slow();
  await page.goto("/react-menu");
  const demo = page.getByRole("group", { name: "Experimente: Pipo, o assistente de IA" });
  const ask = demo.getByRole("button", { name: "Por que o pastel de queijo esgotou?" });

  await ask.click();
  await demo.getByRole("button", { name: "Recusar" }).click({ timeout: 25_000 });
  await expect(demo.getByRole("status")).toHaveText("Tudo bem, não mudei nada.");
  await expect(demo.getByText("Queijo: 0 kg")).toBeVisible();

  await ask.click();
  await demo.getByRole("button", { name: "Aprovar" }).click({ timeout: 25_000 });
  await expect(demo.getByRole("status")).toHaveText("Pronto! O pastel de queijo voltou ao cardápio.");
  await expect(demo.getByText("Queijo: 5 kg")).toBeVisible();
  await expect(demo.getByText("À venda")).toBeVisible();
});

test.describe("com movimento reduzido", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("o cartão mostra a cena parada, esperando aprovação", async ({ page }) => {
    await page.goto("/");
    const panel = page.getByRole("tabpanel", { name: "Pipo" });
    await expect(panel.getByText("Aprovar", { exact: true })).toBeVisible();
    await page.waitForTimeout(3500);
    await expect(panel.getByText("Queijo: 0 kg")).toBeVisible();
  });
});
