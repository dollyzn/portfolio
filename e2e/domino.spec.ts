import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });
test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });
const PATH = "/lab/domino";

test("o dedo desenha as peças, um toque derruba tudo e elas se levantam", async ({ page }) => {
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  const knock = page.getByRole("button", { name: "Derrubar" });
  await expect(knock).toBeEnabled({ timeout: 30_000 });
  const ready = Number(await stage.getAttribute("data-count"));
  expect(ready).toBeGreaterThan(20);

  await page.mouse.move(420, 300);
  await page.mouse.down();
  for (let step = 1; step <= 20; step++) await page.mouse.move(420 + step * 14, 300 + Math.sin(step / 4) * 40);
  await page.mouse.up();
  // O caminho pronto deu lugar ao desenho.
  await expect.poll(async () => Number(await stage.getAttribute("data-count"))).toBeLessThan(ready);
  const drawn = Number(await stage.getAttribute("data-count"));
  expect(drawn).toBeGreaterThan(4);
  await expect(stage).toHaveAttribute("data-falling", "false");

  await page.mouse.click(430, 305);
  await expect(stage).toHaveAttribute("data-falling", "true");
  await expect(stage).toHaveAttribute("data-falling", "false", { timeout: 40_000 });
  expect(Number(await stage.getAttribute("data-count"))).toBe(drawn);

  await page.getByRole("button", { name: "Limpar a mesa" }).click();
  await expect(stage).toHaveAttribute("data-count", "0");
  await expect(knock).toBeDisabled();
  await page.getByRole("button", { name: "Outro caminho" }).click();
  await expect(knock).toBeEnabled();
});

test("só com o teclado: Espaço derruba", async ({ page }) => {
  await page.goto(PATH);
  await expect(page.getByRole("button", { name: "Derrubar" })).toBeEnabled({ timeout: 30_000 });
  await page.keyboard.press("Space");
  await expect(page.locator(".lab-stage")).toHaveAttribute("data-falling", "true");
  await page.getByRole("button", { name: "Levantar" }).click();
  await expect(page.locator(".lab-stage")).toHaveAttribute("data-falling", "false");
});
