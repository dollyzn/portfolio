import { expect, test } from "./fixtures";
import { device, onPath, pairUp, press } from "./pair";

test.describe.configure({ mode: "default", timeout: process.env.CI ? 180_000 : 60_000 });
test.use({ locale: "pt-BR" });

test("sozinho, o teclado e as cordas tocam, e trocar de lado troca os papéis", async ({ page }) => {
  await page.goto("/lab/piano-a-dois");
  const stage = page.locator(".lab-stage");
  await expect(page.getByRole("button", { name: "Trocar de lado" })).toBeVisible({ timeout: 30_000 });
  await expect(stage).toHaveAttribute("data-half", "high");
  await expect(page.getByText("Você faz a melodia. O parceiro virtual faz os acordes.")).toBeAttached();
  for (const key of ["a", "d", "g", ";", "q"]) await page.keyboard.press(key, { delay: 60 });
  // O dedo passa pelas cordas, no meio da tela.
  await page.mouse.move(300, 300);
  await page.mouse.down();
  await page.mouse.move(900, 300, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => Number(await stage.getAttribute("data-knots")), { timeout: 20_000 }).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Trocar de lado" }).click();
  await expect(stage).toHaveAttribute("data-half", "low");
  await page.getByRole("button", { name: "Tirar a base" }).click();
  await expect(page.getByRole("button", { name: "Pôr a base" })).toBeVisible();
});

test("dois aparelhos formam um piano, e a troca de caminho não perde nota", async ({ browser }) => {
  const one = await device(browser);
  const two = await device(browser, { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  await pairUp(one.page, two.page, "/lab/piano-a-dois");
  await onPath(one.page, "direct");
  for (const { page } of [one, two]) await expect(page.getByRole("button", { name: "Trocar de lado" })).toBeVisible({ timeout: 30_000 });
  const [here, there] = [one, two].map(({ page }) => page.locator(".lab-stage"));
  await expect(here).toHaveAttribute("data-half", "high");
  await expect(there).toHaveAttribute("data-half", "low");
  await expect(one.page.getByText("A outra pessoa faz os acordes.")).toBeAttached();
  for (const key of ["a", "s", "d", "f"]) await one.page.keyboard.press(key, { delay: 50 });
  await expect(there).toHaveAttribute("data-theirs", "4");
  await press(one.page, "VPS");
  await onPath(two.page, "relay");
  const box = (await there.boundingBox())!;
  for (const part of [0.3, 0.45, 0.6]) await two.page.touchscreen.tap(box.width * part, 500);
  await expect(here).toHaveAttribute("data-theirs", "3");
  // Cada um fica sempre com uma metade diferente.
  await two.page.getByRole("button", { name: "Trocar de lado" }).click();
  await expect(here).toHaveAttribute("data-half", "low");
  await expect(there).toHaveAttribute("data-half", "high");
  await one.page.getByRole("button", { name: "Desligar", exact: true }).click();
  await expect(one.page.getByText("O parceiro virtual faz a melodia.")).toBeAttached();
  for (const { noise } of [one, two]) expect(noise).toEqual([]);
});
