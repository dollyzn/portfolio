import { EXPERIMENTS } from "../src/lab/experiments";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });

for (const { id, path } of EXPERIMENTS)
  test(`${id}: conta como foi feito, e a volta para o Lab está sempre à vista`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator(".lab-stage :is(canvas, svg)").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Lab", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Como foi feito" }).click();
    const dialog = page.getByRole("dialog", { name: "Como foi feito" });
    await expect(dialog.locator("section p")).toHaveCount(4);
    for (const text of await dialog.locator("section p").allInnerTexts()) expect(text).toMatch(/^[^{}]{20,}$/);
    await expect(dialog.getByRole("link", { name: "Ver o código" })).toHaveAttribute("href", new RegExp(`/src/lab/${id}$`));
    // O Esc fecha só o texto: a pessoa continua no experimento.
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  });

/** Quanto da chapa está pintado, em pontos. */
const painted = () => {
  const canvas = document.querySelector<HTMLCanvasElement>(".lab-xray canvas")!;
  // Lê de uma cópia: ler o próprio desenho várias vezes o tiraria da placa de vídeo, e o navegador avisa.
  const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height }).getContext("2d", { willReadFrequently: true })!;
  copy.drawImage(canvas, 0, 0);
  const { data } = copy.getImageData(0, 0, canvas.width, canvas.height);
  let count = 0;
  for (let at = 3; at < data.length; at += 4) if (data[at] > 60) count++;
  return count;
};

for (const { id, path } of EXPERIMENTS.filter((one) => "xray" in one))
  test(`${id}: o raio X acende, desenha e apaga ao sair`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator(".lab-stage :is(canvas, svg)").first()).toBeVisible();
    const button = page.getByRole("button", { name: "Raio X" });
    await expect(button).toHaveAttribute("aria-pressed", "false");
    if (id === "shadows") {
      // A mão só existe enquanto o botão está apertado.
      const { width, height } = page.viewportSize()!;
      await page.mouse.move(width / 2, height * 0.35);
      await page.mouse.down();
    }
    await button.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".lab-xray-caption")).not.toBeEmpty();
    await expect.poll(() => page.evaluate(painted)).toBeGreaterThan(id === "shadows" ? 2500 : 600);
    await page.mouse.up();
    await page.getByRole("link", { name: /^Próximo/ }).click();
    await expect(page).not.toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator(".lab-xray")).toHaveCount(0);
  });
