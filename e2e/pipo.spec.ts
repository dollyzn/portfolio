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

test("o Pipo leva o pedido do celular ao estoque, e a loja só muda depois do Aprovar", async ({ page }) => {
  test.slow();
  await page.goto("/react-menu");
  const tour = page.getByRole("group", { name: "Um pedido, do celular ao estoque" });
  const says = tour.locator("p[role=status]");
  const press = (name: string) => tour.getByRole("button", { name, exact: true }).click();
  const here = tour.locator("[aria-current=step]");

  // O pedido montado aqui segue valendo nas outras paradas.
  await press("Mais um pastel de carne");
  await expect(tour.getByText("R$ 60,00").first()).toBeVisible();
  await press("Fazer o pedido");
  await expect(here).toHaveText("Balcão");
  await press("Cobrar");
  await expect(says).toHaveText("Aprovado! E o pagamento volta sozinho para o pedido.", { timeout: 15_000 });
  await press("Pôr na fila");
  await expect(here).toHaveText("Fila");
  await press("Preparar");
  await expect(tour.getByText("#12 · 3×")).toBeVisible();
  await press("Fiz todos");
  await expect(here).toHaveText("Estoque");

  await press("Recusar");
  await expect(says).toHaveText("Tudo bem, não mudei nada. O pastel de queijo segue esgotado.");
  await expect(tour.getByText("Esgotado", { exact: true })).toBeVisible();
  await expect(tour.getByRole("button", { name: "Fazer outro pedido" })).toBeFocused();

  // Voltar a uma parada pergunta de novo.
  await press("Estoque");
  await press("Aprovar");
  await expect(says).toHaveText("Pronto! O pastel de queijo voltou ao cardápio.");
  await expect(tour.getByText("À venda", { exact: true })).toBeVisible();
  await press("Fazer outro pedido");
  await expect(here).toHaveText("Celular");
});

test("o Esc na tela real fecha só ela", async ({ page }) => {
  await page.goto("/react-menu");
  const tour = page.getByRole("group", { name: "Um pedido, do celular ao estoque" });
  await tour.getByRole("button", { name: "Cozinha" }).click();
  await tour.getByRole("button", { name: "Ver a tela real" }).click();
  const real = page.getByRole("dialog", { name: "Cozinha" });
  await expect(real.getByRole("img")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(real).toBeHidden();
  await expect(tour).toBeVisible();
  await expect(page).toHaveURL(/react-menu$/);
});

test("o Pipo responde uma pergunta pronta", async ({ page }) => {
  test.slow();
  await page.goto("/react-menu");
  const demo = page.getByRole("group", { name: "Experimente: O que mais o Pipo faz" });
  await demo.getByRole("button", { name: "Como foi o sábado?" }).click();
  await expect(demo.getByRole("status")).toContainText("Foram R$ 1.240", { timeout: 25_000 });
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
