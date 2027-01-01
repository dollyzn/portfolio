import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });
test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });
const PATH = "/lab/nao-faca-nada";

test("os bichos chegam com o sossego, fogem com o cursor e com o teclado, e tudo é dito em texto", async ({ page }) => {
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  const news = page.locator(".lab-quiet-note").getByRole("status");
  await expect(news).toHaveText("Fique parado.");
  await expect(news).toHaveText("Borboletas azuis.", { timeout: 20_000 });
  await expect(news).toHaveText("Um sapo.", { timeout: 40_000 });
  await expect(stage).toHaveAttribute("data-here", "2");
  // Parado, só fica a paisagem.
  await expect(page.locator(".lab-dock > div").first()).toHaveCSS("opacity", "0");

  // O primeiro evento só diz onde o cursor está. O segundo já é movimento.
  await page.mouse.move(300, 300);
  await page.mouse.move(360, 320);
  await expect(news).toHaveText("Todo mundo se escondeu. Fique parado.");
  await expect(stage).toHaveAttribute("data-here", "0");
  await expect(page.locator(".lab-dock > div").first()).toHaveCSS("opacity", "1");

  await expect(news).toHaveText("Um sapo.", { timeout: 40_000 });
  await page.keyboard.press("ArrowDown");
  await expect(news).toHaveText("Todo mundo se escondeu. Fique parado.");
  await expect(page.getByText(/^Recorde 0:\d\d$/)).toBeVisible();
});

test("com menos movimento, os bichos aparecem no lugar", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PATH);
  await expect(page.locator(".lab-stage")).toHaveAttribute("data-here", "1", { timeout: 20_000 });
  await expect(page.locator(".lab-stage canvas")).toBeVisible();
});
