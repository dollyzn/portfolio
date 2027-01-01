import { expect, test } from "./fixtures";
import { EXPERIMENTS } from "../src/lab/experiments";

/**
 * Ao sair, o Next esconde a cena antes de desmontar. Por alguns quadros ela vive sem
 * largura nem altura, e uma conta que divide ou anda por esse tamanho trava a página inteira.
 */
const LANES = 4;
for (let lane = 0; lane < LANES; lane++)
  test(`cena escondida de repente não trava a página, parte ${lane + 1}`, async ({ page }) => {
    test.slow();
    for (const { path } of EXPERIMENTS.filter((_, at) => at % LANES === lane)) {
      await page.goto(path);
      await expect(page.locator(".lab-stage :is(canvas, svg)").first()).toBeVisible();
      await page.evaluate(() => {
        // Os botões também somem: é a mudança de tamanho deles que faz a cena se refazer.
        for (const one of document.querySelectorAll<HTMLElement>(".lab-stage, .lab-dock")) one.style.display = "none";
      });
      await page.waitForTimeout(450);
      const alive = await Promise.race([page.evaluate(() => new Promise<boolean>((done) => requestAnimationFrame(() => done(true)))), new Promise<boolean>((done) => setTimeout(() => done(false), 8000))]);
      expect(alive, `${path} travou com a cena escondida`).toBe(true);
    }
  });
