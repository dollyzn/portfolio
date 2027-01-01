import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });
test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });
const PATH = "/lab/trem-da-madrugada";
/** Sem placa de vídeo, cada quadro sai do processador. */
const SLOW = { timeout: process.env.CI ? 30_000 : 10_000 };

test("o trem parte, a janela se arrasta e a viagem muda de lugar", async ({ page }) => {
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  await expect(stage).toHaveAttribute("data-place", "fields", SLOW);
  // O link de volta continua à vista.
  await expect(page.getByRole("link", { name: "Lab", exact: true }).last()).toBeVisible();
  await expect(async () => {
    // Antes de o som ficar pronto, o botão não faz nada, e por isso se tenta de novo. O clique é inteiro:
    // com limite de tempo, uma máquina lenta o cortava no meio a cada tentativa.
    await page.getByRole("button", { name: "Partir" }).evaluateAll((all: HTMLElement[]) => all.forEach((one) => one.click()));
    await expect(stage).toHaveAttribute("data-riding", "true", { timeout: 1000 });
  }).toPass({ timeout: process.env.CI ? 120_000 : 60_000 });
  await expect(page.getByRole("button", { name: "Partir" })).toHaveCount(0);

  const pane = page.getByRole("slider", { name: "Janela" });
  const before = Number(await pane.inputValue());
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 140);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 240, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Number(await pane.inputValue())).toBeGreaterThan(before + 15);

  await page.getByRole("slider", { name: "Velocidade" }).fill("100");
  await page.getByRole("slider", { name: "Chuva" }).fill("0");
  // Oito compassos de campo, e a vila chega.
  await expect(stage).toHaveAttribute("data-place", "village", { timeout: process.env.CI ? 150_000 : 60_000 });
  await expect(page.getByText("Uma vila.")).toBeAttached();
});

test("só com o teclado, e com menos movimento, o trem também anda", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  await expect(stage.locator("canvas")).toBeVisible(SLOW);
  await expect(async () => {
    await page.keyboard.press("Space");
    await expect(stage).toHaveAttribute("data-riding", "true", { timeout: 1000 });
  }).toPass({ timeout: process.env.CI ? 120_000 : 60_000 });
  const speed = page.getByRole("slider", { name: "Velocidade" });
  await speed.focus();
  const before = Number(await speed.inputValue());
  await page.keyboard.press("ArrowRight");
  expect(Number(await speed.inputValue())).toBe(before + 1);
});
