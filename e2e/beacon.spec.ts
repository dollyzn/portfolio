import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { device, onPath, pairUp, press } from "./pair";

test.use({ locale: "pt-BR" });
test.slow();

const PATH = "/lab/farol";
const stage = (page: Page) => page.locator(".lab-beacon-stage");
const data = (page: Page) => stage(page).evaluate((node) => ({ ...(node as HTMLElement).dataset }) as Record<string, string>);
/** Conduz como uma pessoa: vira o leme para o lado em que a luz está e baixa a vela no vermelho. Devolve quanto andou. */
async function sail(page: Page, seconds: number) {
  await page.getByRole("button", { name: "Subir a vela" }).click();
  const begin = Number((await data(page)).y);
  const until = Date.now() + seconds * 1000;
  let [held, h, low] = [null as string | null, 0, false];
  let last = [0, begin];
  while (Date.now() < until) {
    const now = await data(page);
    if (now.phase !== "go") break;
    const [x, y] = [Number(now.x), Number(now.y)];
    const [lx, ly] = now.light.split(",").map(Number);
    if (Math.hypot(x - last[0], y - last[1]) > 0.3) {
      h = Math.atan2(x - last[0], y - last[1]);
      last = [x, y];
    }
    const turn = Math.atan2(lx - x, ly - y) - h;
    const bearing = Math.atan2(Math.sin(turn), Math.cos(turn));
    const key = bearing > 0.15 ? "ArrowRight" : bearing < -0.15 ? "ArrowLeft" : null;
    if (key !== held) {
      if (held) await page.keyboard.up(held);
      if (key) await page.keyboard.down(key);
      held = key;
    }
    if ((now.lamp === "red") !== low) {
      low = !low;
      await page.getByRole("button", { name: low ? "Baixar a vela" : "Subir a vela" }).click();
    }
    await page.waitForTimeout(100);
  }
  if (held) await page.keyboard.up(held);
  return Number((await data(page)).y) - begin;
}

test("sozinho: o ajudante ilumina e quem conduz avança; no farol, o barco só aparece na luz ou no lampião", async ({ page }) => {
  await page.goto(PATH);
  await expect(stage(page).locator("canvas")).toHaveCount(2);
  await page.getByRole("button", { name: "Conduzir o barco" }).click();
  await expect(page.getByText("Verde: por aqui")).toBeVisible({ timeout: 10_000 });
  expect(await sail(page, 14)).toBeGreaterThan(18);
  // Quem não vê a tela ouve de que lado a luz está.
  await expect(page.getByText(/^Luz (verde|branca|vermelha) /)).toBeAttached();

  await page.reload();
  await page.getByRole("button", { name: "Cuidar do farol" }).click();
  await expect(stage(page)).toHaveAttribute("data-role", "keeper");
  await expect(stage(page)).toHaveAttribute("data-seen", "yes");
  await page.getByRole("button", { name: "Por aqui" }).click();
  // A luz foge do barco: ele some do mapa, para, e pisca o lampião.
  await page.keyboard.down("ArrowUp");
  await expect(stage(page)).toHaveAttribute("data-seen", "no", { timeout: 15_000 });
  await expect.poll(async () => data(page).then(({ light, y }) => Number(light.split(",")[1]) - Number(y)), { timeout: 20_000 }).toBeGreaterThan(70);
  await page.keyboard.up("ArrowUp");
  await expect(stage(page)).toHaveAttribute("data-seen", "yes", { timeout: 25_000 });
  await expect(page.getByText("O barco piscou: Estou aqui")).toBeAttached();
  await page.keyboard.press("3");
  await expect(page.getByRole("button", { name: "Pare", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("dois aparelhos: papéis opostos, sinais dos dois lados, queda no meio e saída de uma pessoa", async ({ browser }) => {
  const [one, two] = await Promise.all([device(browser), device(browser)]);
  await pairUp(one.page, two.page, PATH);
  await onPath(one.page, "direct");
  // Quem convida fica com o mapa, e quem chega, com o barco: o mesmo mar dos dois lados.
  await expect(stage(one.page)).toHaveAttribute("data-role", "keeper");
  await expect(stage(two.page)).toHaveAttribute("data-role", "skipper");
  // Ninguém se mexe antes de a vela subir.
  await one.page.waitForTimeout(600);
  expect(Number((await data(two.page)).y)).toBeLessThan(2.5);
  await one.page.getByRole("button", { name: "Por aqui" }).click();
  await expect(two.page.getByText("Verde: por aqui")).toBeVisible();
  await two.page.getByRole("button", { name: "Subir a vela" }).click();
  await expect.poll(async () => Number((await data(one.page)).y), { timeout: 15_000 }).toBeGreaterThan(8);
  await two.page.getByRole("button", { name: "Baixar a vela" }).click();
  await one.page.keyboard.down("ArrowUp");
  await expect(stage(one.page)).toHaveAttribute("data-seen", "no", { timeout: 15_000 });
  await one.page.keyboard.up("ArrowUp");
  await two.page.getByRole("button", { name: "Sim", exact: true }).click();
  await expect(one.page.getByText("O barco piscou: Sim")).toBeAttached();
  await expect(stage(one.page)).toHaveAttribute("data-seen", "yes");

  // Pelo servidor o jogo é o mesmo.
  await press(one.page, "VPS");
  await onPath(two.page, "relay");
  await one.page.getByRole("button", { name: "Pare", exact: true }).click();
  await expect(two.page.getByText("Vermelha: baixe a vela")).toBeVisible();

  // Com a conexão caída a noite espera; quando ela volta, o barco segue de onde estava.
  await two.page.evaluate(() => window.__cut(1500));
  await expect(one.page.getByText("A conexão caiu. Voltando.")).toBeVisible();
  await expect(one.page.getByText("A conexão caiu. Voltando.")).toBeHidden({ timeout: 15_000 });
  await one.page.getByRole("button", { name: "Olhe", exact: true }).click();
  await expect(two.page.getByText("Branca: olhe em volta")).toBeVisible();

  // Quem conduz sai: o ajudante assume o barco, e o mapa continua.
  await two.page.getByRole("button", { name: "Desligar", exact: true }).click();
  await expect(one.page.getByText("O outro saiu. Um ajudante virtual ficou no lugar")).toBeVisible();
  await expect(stage(one.page)).toHaveAttribute("data-mate", "virtual");
  await expect(stage(one.page)).toHaveAttribute("data-phase", "go");
  await one.page.getByRole("button", { name: "Por aqui" }).click();
  for (const { noise, context } of [one, two]) {
    expect(noise).toEqual([]);
    await context.close();
  }
});

test("a voz passa pelo servidor quando não há caminho direto, o silêncio não viaja, e sem microfone o jogo segue", async ({ browser }) => {
  const [one, two] = await Promise.all([device(browser, {}, { direct: false }), device(browser, {}, { direct: false })]);
  await one.page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      await audio.resume();
      const [tone, gain, out] = [audio.createOscillator(), audio.createGain(), audio.createMediaStreamDestination()];
      gain.gain.value = 0;
      tone.connect(gain).connect(out);
      tone.start();
      Object.assign(window, { __speak: (loud: number) => void (gain.gain.value = loud) });
      return out.stream;
    };
  });
  await two.page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("não", "NotAllowedError"));
  });
  await pairUp(one.page, two.page, PATH);
  await onPath(one.page, "relay");
  const mic = async (page: Page) => {
    await page.getByRole("button", { name: "Usar o microfone" }).click();
    await page.getByRole("button", { name: "Ligar o microfone" }).click();
  };
  await mic(one.page);
  await expect(one.page.getByRole("button", { name: "Ficar mudo" })).toBeVisible();
  const voices = async () => Number((await data(two.page)).voices ?? 0);
  await one.page.waitForTimeout(900);
  expect(await voices()).toBe(0);
  await one.page.evaluate(() => (window as unknown as { __speak(loud: number): void }).__speak(0.4));
  await expect.poll(voices, { timeout: 15_000 }).toBeGreaterThan(3);
  await one.page.getByRole("button", { name: "Ficar mudo" }).click();
  await one.page.waitForTimeout(600);
  const quiet = await voices();
  await one.page.waitForTimeout(900);
  expect(await voices()).toBe(quiet);
  // Quem recusa o microfone continua com os sinais.
  await mic(two.page);
  await expect(two.page.getByText("Os sinais de luz dão a mesma chance de chegar.")).toBeVisible();
  await two.page.getByRole("button", { name: "Estou aqui" }).click();
  await expect(one.page.getByText("O barco piscou: Estou aqui")).toBeAttached();
  for (const { noise, context } of [one, two]) {
    expect(noise).toEqual([]);
    await context.close();
  }
});

test("a noite inteira: chegar mostra a rota dos dois e troca os papéis", async ({ page }) => {
  // Uma noite de verdade dura mais de três minutos: ela roda na lista completa, e não a cada mudança.
  test.skip(!!process.env.CI);
  test.setTimeout(330_000);
  await page.goto(PATH);
  await page.getByRole("button", { name: "Conduzir o barco" }).click();
  await sail(page, 300);
  const end = page.getByRole("region", { name: "A rota da noite" });
  await expect(end).toBeVisible({ timeout: 10_000 });
  await expect(end.getByRole("heading", { name: "Vocês chegaram" })).toBeVisible();
  await expect(end.locator("canvas")).toBeVisible();
  await end.getByRole("button", { name: "Trocar de papel" }).click();
  await expect(stage(page)).toHaveAttribute("data-role", "keeper");
});
