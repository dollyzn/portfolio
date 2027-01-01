import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });
test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });

test("sem câmera, o cursor e as setas fazem o bicho cantar", async ({ page }) => {
  await page.goto("/lab/caretas");
  const stage = page.locator(".lab-stage");
  await expect(stage.locator("canvas")).toBeVisible();
  const box = (await stage.boundingBox())!;
  // Em cima e à direita: a nota mais alta, com eco.
  await page.mouse.move(box.width * 0.8, 20);
  await page.mouse.down();
  await expect(stage).toHaveAttribute("data-singing", "true", { timeout: 20_000 });
  await expect(stage).toHaveAttribute("data-note", "6");
  await expect(stage).toHaveAttribute("data-tilt", "right");
  await page.mouse.up();
  await expect(stage).toHaveAttribute("data-singing", "false");
  for (let time = 0; time < 2; time++) {
    await page.keyboard.press("ArrowDown");
    await expect(stage).toHaveAttribute("data-note", String(5 - time));
  }
  await page.keyboard.down("ArrowLeft");
  await page.keyboard.down("Space");
  await expect(stage).toHaveAttribute("data-singing", "true");
  await expect(stage).toHaveAttribute("data-tilt", "left");
  await page.keyboard.up("Space");
  await expect(stage).toHaveAttribute("data-singing", "false");
});
