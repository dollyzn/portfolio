import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });
test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });
const PATH = "/lab/kintsugi";

test("o vaso cai, os cacos voltam um a um e dá para guardar e quebrar de novo", async ({ page }) => {
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  await expect(stage.locator("canvas")).toBeVisible();
  await expect(stage).toHaveAttribute("data-phase", "whole");
  const box = (await stage.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.36);
  await expect(stage).toHaveAttribute("data-phase", "loose");
  const left = async () => Number(await stage.getAttribute("data-left"));
  const all = await left();
  expect(all).toBeGreaterThan(8);

  // Um toque em um caco leva só aquele. A mesa é varrida até achar um.
  const join = page.getByRole("button", { name: "Juntar um caco" });
  for (let at = 0; at < 24 && (await left()) === all; at++) await page.mouse.click(box.x + box.width * (0.08 + (at % 8) * 0.12), box.y + box.height * (0.42 + Math.floor(at / 8) * 0.13));
  expect(await left()).toBe(all - 1);

  await expect(async () => {
    if ((await stage.getAttribute("data-phase")) === "loose") await join.dispatchEvent("click", {}, { timeout: 1000 });
    await expect(stage).toHaveAttribute("data-phase", "done", { timeout: 900 });
  }).toPass({ timeout: process.env.CI ? 90_000 : 30_000, intervals: [50] });
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Guardar imagem" }).click();
  expect((await saved).suggestedFilename()).toBe("kintsugi.png");

  await page.getByRole("button", { name: "Derrubar de novo" }).click();
  await expect(stage).toHaveAttribute("data-phase", "loose");
  await page.getByRole("button", { name: "Outro vaso" }).click();
  await expect(stage).toHaveAttribute("data-phase", "whole");
});

test("nenhum caco descansa debaixo do título nem dos botões, do celular à tela grande", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [800, 1100], [1024, 768], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: "Outro vaso" }).click();
    await page.getByRole("button", { name: "Derrubar" }).click();
    await expect(stage).toHaveAttribute("data-phase", "loose");
    await expect(stage, `${width}x${height}`).toHaveAttribute("data-spread", "clear");
  }
});

test("só com o teclado, e sem movimento", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  await expect(stage.locator("canvas")).toBeVisible();
  await expect(async () => {
    await page.keyboard.press("Space");
    await expect(stage).toHaveAttribute("data-phase", "done", { timeout: 400 });
  }).toPass({ timeout: process.env.CI ? 90_000 : 30_000, intervals: [50] });
  await page.keyboard.press("ArrowLeft");
});
