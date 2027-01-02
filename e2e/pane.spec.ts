import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { device, onPath, pairUp, press } from "./pair";

test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });
test.use({ locale: "pt-BR" });
const PATH = "/lab/mesmo-vidro";
const SLOW = process.env.CI ? 45_000 : 15_000;
const stage = (page: Page) => page.locator(".lab-stage");
const meets = async (page: Page) => Number(await stage(page).getAttribute("data-meets"));
/** O meio do vidro, na tela deste aparelho, mais um desvio. */
const middle = async (page: Page, dx = 0) => {
  const [x, y] = (await stage(page).getAttribute("data-middle"))!.split(" ").map(Number);
  const box = (await stage(page).boundingBox())!;
  return { x: box.x + x + dx, y: box.y + y };
};
const touch = async (page: Page, dx = 0) => {
  const { x, y } = await middle(page, dx);
  await page.mouse.move(x - 3, y);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 3 });
};

test("sozinho, a visita oferece o dedo e a pessoa o encontra, também só pelo teclado", async ({ page }) => {
  await page.goto(PATH);
  await expect(stage(page).locator("canvas")).toBeVisible();
  await expect(stage(page)).toHaveAttribute("data-far", "guest");
  // Segura o dedo no meio: a visita vem encostar nele.
  await page.keyboard.down("Space");
  await expect.poll(() => meets(page), { timeout: 40_000 }).toBeGreaterThan(0);
  await expect(page.getByRole("status").filter({ hasText: /^Os dedos se encontraram/ })).toHaveCount(1);
  await page.keyboard.up("Space");
  await page.keyboard.press("ArrowLeft");
  await page.getByRole("button", { name: "Embaçar" }).click();
  await page.getByRole("button", { name: "Legível" }).click();
  await expect(page.getByRole("button", { name: "Legível" })).toHaveAttribute("aria-pressed", "true");
});

for (const direct of [true, false])
  test(`dois aparelhos no mesmo vidro, ${direct ? "ligados direto" : "pelo servidor"}: os dedos se acham no espelho e no legível`, async ({ browser }) => {
    test.slow();
    const one = await device(browser, { viewport: { width: 1000, height: 760 } }, { direct });
    const two = await device(browser, { viewport: { width: 390, height: 780 } }, { direct });
    await pairUp(one.page, two.page, PATH);
    await onPath(one.page, direct ? "direct" : "relay");
    for (const { page } of [one, two]) await expect(stage(page)).toHaveAttribute("data-far", "person");

    // O painel de diagnóstico abre na frente do vidro em tela estreita.
    for (const { page } of [one, two]) await page.getByRole("complementary", { name: "Diagnóstico do som" }).getByRole("button", { name: "Recolher" }).click();

    // Cada um toca à direita do próprio vidro: no espelho, são lugares opostos.
    await touch(one.page, 70);
    await touch(two.page, 70);
    await one.page.waitForTimeout(900);
    expect(await meets(one.page)).toBe(0);
    for (const { page } of [one, two]) await page.mouse.up();
    // No meio, os dois se encontram, e a mesma coisa acontece nas duas telas.
    await touch(one.page);
    await touch(two.page);
    for (const { page } of [one, two]) await expect.poll(() => meets(page), { timeout: SLOW }).toBe(1);
    for (const { page } of [one, two]) await page.mouse.up();

    // Uma pessoa muda para legível, e a outra tela acompanha.
    await two.page.getByRole("button", { name: "Legível" }).click();
    await expect(one.page.getByRole("button", { name: "Legível" })).toHaveAttribute("aria-pressed", "true");
    if (!direct) await press(one.page, "Ruim");
    await touch(one.page);
    await touch(two.page);
    for (const { page } of [one, two]) await expect.poll(() => meets(page), { timeout: SLOW }).toBe(2);
    await one.page.getByRole("button", { name: "Embaçar" }).dispatchEvent("click");

    await two.page.evaluate(() => window.__cut(1200));
    await expect(stage(two.page)).toHaveAttribute("data-far", "person", { timeout: 20_000 });
    await one.page.mouse.up();
    await two.page.mouse.up();
    await one.page.getByRole("button", { name: "Desligar", exact: true }).click();
    for (const { page } of [one, two]) await expect(stage(page)).toHaveAttribute("data-far", "guest", { timeout: 20_000 });
    for (const { noise, context } of [one, two]) {
      expect(noise).toEqual([]);
      await context.close();
    }
  });
