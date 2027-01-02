import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { device, onPath, pairUp, press } from "./pair";

test.use({ locale: "pt-BR" });
test.slow();

const PATH = "/lab/pingue-pongue-no-escuro";
const stage = (page: Page) => page.locator(".lab-stage");
const rally = async (page: Page) => Number(await stage(page).getAttribute("data-rally"));
const scoreOf = (page: Page) => stage(page).getAttribute("data-score");

/** Uma mão que bate na hora em que a bola chega, pelo teclado. `__off` é o erro dela, em ms; sem ele, ela para. */
function hand(page: Page, off: number | null = 0) {
  return page.evaluate((off) => {
    const w = window as unknown as { __off: number | null; __hand?: true };
    w.__off = off;
    if (w.__hand) return;
    w.__hand = true;
    const stage = document.querySelector<HTMLElement>(".lab-stage")!;
    let seen = "";
    new MutationObserver(() => {
      const due = stage.dataset.due ?? "";
      if (due === seen) return;
      seen = due;
      if (due && w.__off !== null) setTimeout(() => dispatchEvent(new KeyboardEvent("keydown", { key: " " })), Number(due) + w.__off - performance.now());
    }).observe(stage, { attributes: true, attributeFilter: ["data-due"] });
  }, off);
}
const open = async (page: Page) => {
  await page.goto(PATH);
  await expect(stage(page).locator("canvas")).toBeVisible();
};

test("sozinho: o saque, a troca de bolas, o ponto perdido e o jogo inteiro", async ({ page }) => {
  await open(page);
  await expect(page.getByText("Toque para sacar")).toBeVisible();
  await hand(page);
  await page.keyboard.press("Space");
  await expect.poll(() => rally(page), { timeout: 20_000 }).toBeGreaterThan(3);
  await expect(page.getByText(/\d batidas/)).toBeVisible();
  // Uma raquetada bem antes da hora perde a bola, e a tela diz por quê.
  await hand(page, -330);
  await expect.poll(async () => (await scoreOf(page))!.split("-")[1], { timeout: 20_000 }).toBe("1");
  await hand(page, null);
  // Dali em diante a pessoa só saca: o jogo fecha em cinco, e recomeça do zero.
  await expect(async () => {
    if (await page.getByText("Toque para sacar").isVisible()) await page.keyboard.press("Space");
    expect((await scoreOf(page))!.split("-").map(Number).some((points) => points === 5)).toBe(true);
  }).toPass({ timeout: 60_000, intervals: [400] });
  await page.getByRole("button", { name: "Jogar de novo" }).click();
  await expect(stage(page)).toHaveAttribute("data-score", "0-0");
});

test("um toque na mão avisa um pouco antes da hora, sempre à mesma distância", async ({ page }) => {
  await page.addInitScript(() => {
    const buzzes: [at: number, due: number][] = [];
    Object.assign(window, { __buzzes: buzzes });
    navigator.vibrate = (pattern) => {
      const due = Number(document.querySelector<HTMLElement>(".lab-stage")?.dataset.due);
      if (pattern === 18) buzzes.push([performance.now(), due]);
      return true;
    };
  });
  await open(page);
  await hand(page);
  await page.keyboard.press("Space");
  const buzzes = () => page.evaluate(() => (window as unknown as { __buzzes: [number, number][] }).__buzzes);
  await expect.poll(async () => (await buzzes()).length, { timeout: 30_000 }).toBeGreaterThan(3);
  for (const [at, due] of await buzzes()) expect(Math.abs(due - at - 300)).toBeLessThan(90);
});

test("quem não ouve vê a bola o tempo todo, e troca de adversário", async ({ page }) => {
  await open(page);
  const help = page.getByRole("button", { name: "Ver a bola" });
  await help.click();
  await expect(help).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "A Parede" }).click();
  await expect(page.getByRole("button", { name: "A Parede" })).toHaveAttribute("aria-pressed", "true");
  await hand(page);
  await stage(page).click({ position: { x: 300, y: 200 } });
  await expect.poll(() => rally(page), { timeout: 20_000 }).toBeGreaterThan(1);
});

test("o celular vira a raquete com um giro leve, e andar com ele não saca", async ({ page }) => {
  await page.addInitScript(() => {
    for (const event of [DeviceOrientationEvent, DeviceMotionEvent]) Object.assign(event, { requestPermission: () => Promise.resolve("granted") });
    Object.assign(window, { __turn: 0 });
    setInterval(() => dispatchEvent(new DeviceMotionEvent("devicemotion", { acceleration: { x: 0.8, y: 0.4, z: 0.3 }, rotationRate: { alpha: (window as unknown as { __turn: number }).__turn, beta: 20, gamma: 10 } })), 16);
  });
  await open(page);
  const card = page.locator("#lab-controls");
  if (!(await card.locator("section").count())) await card.getByRole("button", { name: "Usar o movimento" }).click();
  await expect(card.getByText("Segure firme")).toBeVisible();
  await card.getByRole("button", { name: "Usar o movimento" }).click();
  await expect(page.getByRole("button", { name: "Parar de usar o movimento" })).toBeVisible();
  // Meio segundo de andar calmo, e um toque na tela com o dedo que segura: nada disso saca.
  await page.waitForTimeout(500);
  await stage(page).click({ position: { x: 300, y: 200 } });
  await expect(stage(page)).toHaveAttribute("data-running", "false");
  await page.evaluate(async () => {
    const w = window as unknown as { __turn: number };
    w.__turn = 260;
    await new Promise((done) => setTimeout(done, 90));
    w.__turn = 0;
  });
  await expect(stage(page)).toHaveAttribute("data-running", "true");
});

test("dois celulares: a bola vai e volta direto e pelo servidor, com atraso e com queda", async ({ browser }) => {
  const [one, two] = await Promise.all([device(browser), device(browser)]);
  const both = [one.page, two.page];
  await pairUp(one.page, two.page, PATH);
  await onPath(one.page, "direct");
  for (const page of both) await hand(page);
  /** Quem tem a vez saca, e a troca cresce nos dois lados. */
  const trade = async (least: number) => {
    await expect(async () => {
      for (const page of both) if (await page.getByText("Toque para sacar").isVisible()) await page.keyboard.press("Space");
      for (const page of both) expect(await rally(page)).toBeGreaterThan(least);
    }).toPass({ timeout: 40_000 });
  };
  await trade(3);

  await press(one.page, "VPS");
  await onPath(two.page, "relay");
  await trade(3);

  /** Um lado para de bater, e os dois contam o mesmo ponto. */
  const agree = async (score: string) => {
    await hand(two.page, null);
    await expect.poll(async () => [await scoreOf(one.page), (await scoreOf(two.page))!.split("-").reverse().join("-")], { timeout: 30_000 }).toEqual([score, score]);
    // A conta da troca só zera quando chega a vez do saque.
    for (const page of both) await expect(stage(page)).toHaveAttribute("data-rally", "0");
    await hand(two.page);
  };
  await press(one.page, "Lenta");
  await agree("1-0");
  await trade(2);
  await press(one.page, "Boa");

  // O segundo cai no meio da troca e volta: a conta continua de onde estava.
  await two.page.evaluate(() => window.__cut(1500));
  await expect(one.page.getByText("A conexão caiu. Voltando.")).toBeVisible();
  await expect(one.page.getByText("A conexão caiu. Voltando.")).toBeHidden({ timeout: 15_000 });
  await onPath(two.page, "relay");
  await agree("2-0");
  await trade(2);

  await two.page.getByRole("button", { name: "Desligar", exact: true }).click();
  await expect(one.page.getByText("O outro saiu. Toque para sacar")).toBeVisible();
  await expect(one.page.getByRole("button", { name: "Lurdes" })).toBeVisible();
  for (const { noise, context } of [one, two]) {
    expect(noise).toEqual([]);
    await context.close();
  }
});
