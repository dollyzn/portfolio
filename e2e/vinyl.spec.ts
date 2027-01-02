import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });
const PATH = "/lab/disco-desenhado";
const stage = (page: Page) => page.locator(".lab-stage");
const strokes = async (page: Page) => Number(await stage(page).getAttribute("data-strokes"));

/** Mede o que sai da caixa: o nó da agulha também vai para um analisador. */
async function ear(page: Page) {
  await page.addInitScript(() => {
    const Real = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends Real {
      constructor(audio: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
        super(audio, name, options);
        const ear = audio.createAnalyser();
        ear.fftSize = 8192;
        this.connect(ear);
        Object.assign(window, {
          __loud: () => {
            const data = new Float32Array(8192);
            ear.getFloatTimeDomainData(data);
            return Math.max(...data.map(Math.abs));
          },
        });
      }
    };
  });
  return () => page.evaluate(() => (window as unknown as { __loud(): number }).__loud());
}

test("o disco já vem desenhado, o traço novo entra na música, e desfazer volta", async ({ page }) => {
  await page.goto(PATH);
  await expect(stage(page)).toHaveAttribute("data-spinning", "sim");
  await expect.poll(() => strokes(page)).toBeGreaterThan(5);
  const before = await strokes(page);
  await page.getByRole("button", { name: "Baixo" }).click();
  const box = (await stage(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, 130];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 30, { steps: 6 });
  await page.mouse.up();
  await expect(stage(page)).toHaveAttribute("data-running", "true");
  await expect.poll(() => strokes(page)).toBe(before + 1);
  await page.getByRole("button", { name: "Desfazer" }).click();
  expect(await strokes(page)).toBe(before);
  await page.getByRole("button", { name: "Limpar o disco" }).click();
  expect(await strokes(page)).toBe(0);
  await expect(page.getByRole("button", { name: "Guardar a capa" })).toBeDisabled();
  await page.getByRole("button", { name: "Outro desenho" }).click();
  await expect.poll(() => strokes(page)).toBeGreaterThan(5);
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Guardar a capa" }).click();
  expect((await saved).suggestedFilename()).toBe("disco-desenhado.png");
});

test("a agulha toca a gravação, a mão arranha e o freio cala", async ({ page }) => {
  const loud = await ear(page);
  await page.goto(PATH);
  await expect.poll(() => strokes(page)).toBeGreaterThan(5);
  await page.getByRole("button", { name: "Baixar a agulha" }).click();
  await expect(stage(page)).toHaveAttribute("data-running", "true");
  await expect.poll(loud, { timeout: 15_000 }).toBeGreaterThan(0.15);
  await page.getByRole("button", { name: "Frear o disco" }).click();
  await expect(stage(page)).toHaveAttribute("data-spinning", "não");
  await expect.poll(loud).toBeLessThan(0.01);
  // Parado, a mão no selo ainda faz o disco falar, para a frente e para trás.
  const box = (await stage(page).boundingBox())!;
  const [x, y] = await page.evaluate(() => {
    const dock = document.querySelector(".lab-dock")!.getBoundingClientRect().top;
    return [innerWidth / 2, 64 + (dock - 78) / 2];
  });
  await page.mouse.move(box.x + x + 50, y);
  await page.mouse.down();
  let most = 0;
  for (let turn = 1; turn <= 12; turn++) {
    const angle = Math.sin(turn / 2) * 1.6;
    await page.mouse.move(box.x + x + Math.cos(angle) * 50, y + Math.sin(angle) * 50, { steps: 3 });
    most = Math.max(most, await loud());
  }
  await page.mouse.up();
  expect(most).toBeGreaterThan(0.08);
  await page.getByRole("button", { name: "Girar o disco" }).click();
  await expect.poll(loud).toBeGreaterThan(0.15);
});

test("a borracha cala enquanto apaga, sem esperar o dedo sair", async ({ page }) => {
  const loud = await ear(page);
  await page.goto(PATH);
  await expect.poll(() => strokes(page)).toBeGreaterThan(5);
  // O primeiro clique tira um botão da tela e o disco cresce um pouco: antes de desenhar, já fica do tamanho final.
  await page.getByRole("button", { name: "Baixar a agulha" }).click();
  await expect(stage(page)).toHaveAttribute("data-running", "true");
  await page.getByRole("button", { name: "Limpar o disco" }).click();
  await page.getByRole("button", { name: "Baixo" }).click();
  const [x, y] = await page.evaluate(() => {
    const dock = document.querySelector(".lab-dock")!.getBoundingClientRect().top;
    return [innerWidth / 2, 64 + ((dock - 78) / 2) * 1.6];
  });
  // O disco anda debaixo do dedo parado: segurar já desenha um arco.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  await expect.poll(loud, { timeout: 15_000, intervals: [100] }).toBeGreaterThan(0.15);

  await page.getByRole("button", { name: "Apagar" }).click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Uma volta inteira leva quase quatro segundos. Na outra volta, com o dedo ainda no disco, sobra só a poeira.
  await page.waitForTimeout(4800);
  let most = 0;
  for (let time = 0; time < 24; time++) {
    most = Math.max(most, await loud());
    await page.waitForTimeout(160);
  }
  expect(await strokes(page)).toBe(1);
  expect(most).toBeLessThan(0.06);
  await page.mouse.up();
  await expect.poll(() => strokes(page)).toBe(2);
  // Desfazer traz a música de volta.
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect.poll(loud, { timeout: 15_000, intervals: [100] }).toBeGreaterThan(0.15);
});

test("só com o teclado: escolhe a cor, a altura e carimba na agulha", async ({ page }) => {
  await page.goto(PATH);
  await expect.poll(() => strokes(page)).toBeGreaterThan(5);
  await page.getByRole("button", { name: "Limpar o disco" }).click();
  await page.keyboard.press("2");
  await expect(page.getByRole("button", { name: "Baixo" })).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  for (const key of ["ArrowUp", "Space", "ArrowDown", "Space", "ArrowRight", "Space"]) await page.keyboard.press(key);
  await expect.poll(() => strokes(page)).toBe(3);
  await expect(page.getByRole("status").filter({ hasText: "3 traços no disco." })).toHaveCount(1);
});
