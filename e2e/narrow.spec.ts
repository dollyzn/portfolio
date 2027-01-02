import { EXPERIMENTS } from "../src/lab/experiments";
import { expect, test } from "./fixtures";

/** O que não pode ficar embaixo dos botões do alto nem do título: o visor do cofre e as teclas do piano. */
const KEEP: Partial<Record<(typeof EXPERIMENTS)[number]["id"], string>> = { safe: ".lab-safe-pin", pong: ".lab-pong-call", reply: ".lab-reply-line", fold: ".lab-fold-says" };

test.use({ locale: "pt-BR", hasTouch: true });

for (const [width, height] of [
  [320, 640],
  [390, 844],
])
  test(`em ${width} px, os botões do alto não cobrem nada do que se lê`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const [id, what] of Object.entries(KEEP)) {
      await page.goto(EXPERIMENTS.find((one) => one.id === id)!.path);
      const one = page.locator(what).first();
      await expect(one, id).toBeVisible();
      const tools = (await page.locator("[data-lab-tools]").boundingBox())!;
      const back = (await page.getByRole("link", { name: "Lab", exact: true }).boundingBox())!;
      const box = (await one.boundingBox())!;
      for (const top of [tools, back]) expect(box.x < top.x + top.width && top.x < box.x + box.width && box.y < top.y + top.height && top.y < box.y + box.height, id).toBe(false);
      expect(tools.x, id).toBeGreaterThanOrEqual(back.x + back.width);
    }
  });
