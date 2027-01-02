import type { Page } from "@playwright/test";
import { WebSocket } from "ws";
import { expect, test } from "./fixtures";
import { device, TOGETHER } from "./pair";

const PATH = "/lab/fogueira";
/** Sem placa de vídeo, montar a cena demora. */
const LONG = { timeout: 25_000 };
const stage = (page: Page) => page.locator("[data-state]");
const here = async (page: Page) => Number(await stage(page).getAttribute("data-here"));
const all = async (page: Page) => Number(await stage(page).getAttribute("data-all"));

/** Um cliente simulado: fala o que o site fala, sem desenhar nada. */
const spark = () =>
  new Promise<{ line: WebSocket; say(gesture: object): void; heard: { is: string; done?: { kind: string }[] }[] }>((ready, failed) => {
    const line = new WebSocket(`${TOGETHER.replace("http", "ws")}/encontro/fogueira`, { origin: TOGETHER });
    const heard: { is: string }[] = [];
    line.on("message", (data) => heard.push(JSON.parse(String(data))));
    line.on("open", () => ready({ line, say: (gesture) => line.send(JSON.stringify(gesture)), heard }));
    line.on("error", failed);
  });

test.use({ locale: "pt-BR" });
// Todos aqui dividem a mesma fogueira: um teste de cada vez, para um não contar a gente do outro.
test.describe.configure({ mode: "serial" });

test("sem serviço, a fogueira continua e diz que está sem ligação", async ({ page }) => {
  await page.goto(PATH);
  await expect(stage(page)).toHaveAttribute("data-state", "alone", LONG);
  await expect(page.getByText("Sem ligação agora. Esta fogueira é só sua.")).toBeVisible();
  const heat = async () => Number(await stage(page).getAttribute("data-heat"));
  await expect.poll(heat, LONG).toBeGreaterThan(0.3);
  const before = await heat();
  await page.getByRole("button", { name: "Lenha" }).click();
  await expect.poll(heat).toBeGreaterThan(before + 0.1);
  // A lenha descansa, e o teclado faz o resto.
  await expect(page.getByRole("button", { name: "Lenha" })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("1");
  await page.keyboard.press("g");
  await page.keyboard.press("ArrowLeft");
  await expect(stage(page)).toHaveAttribute("data-mine", "3");
});

test("uma pessoa sozinha sabe que está só, e quem chega, age e sai aparece na hora", async ({ browser }) => {
  test.slow();
  const one = await device(browser);
  await one.page.goto(TOGETHER + PATH);
  await expect(one.page.getByText("Só você por aqui agora", { exact: true })).toBeVisible(LONG);
  const two = await device(browser);
  await two.page.goto(TOGETHER + PATH);
  await expect(one.page.getByText("Você e mais 1 faísca aqui agora")).toBeVisible(LONG);
  await expect(two.page.getByText("Você e mais 1 faísca aqui agora")).toBeVisible();
  await two.page.getByRole("button", { name: "Brilhar" }).click();
  await expect(stage(one.page)).toHaveAttribute("data-theirs", "1");
  // A queda: cada um volta a ver só a si, e a roda se refaz sozinha.
  await two.page.evaluate(() => window.__cut(2500));
  await expect(two.page.getByText("Sem ligação agora")).toBeVisible();
  await expect(one.page.getByText("Só você por aqui agora", { exact: true })).toBeVisible();
  await expect(one.page.getByText("Você e mais 1 faísca aqui agora")).toBeVisible(LONG);
  // Sair para outra página é sair da roda.
  await two.page.goto(`${TOGETHER}/lab`);
  await expect(one.page.getByText("Só você por aqui agora", { exact: true })).toBeVisible();
  expect([...one.noise, ...two.noise]).toEqual([]);
  await one.context.close();
  await two.context.close();
});

test("com cinco navegadores, todos se veem e o gesto de um chega aos outros quatro", async ({ browser }) => {
  test.setTimeout(150_000);
  const ring = [];
  for (let at = 0; at < 5; at++) {
    const one = await device(browser, { viewport: { width: 320, height: 400 }, reducedMotion: "reduce" });
    await one.page.goto(TOGETHER + PATH);
    await expect(stage(one.page)).toHaveAttribute("data-state", "in", { timeout: 60_000 });
    ring.push(one);
  }
  for (const { page } of ring) await expect.poll(() => here(page), LONG).toBe(5);
  await ring[2].page.keyboard.press("4");
  for (const at of [0, 1, 3, 4]) await expect(stage(ring[at].page)).toHaveAttribute("data-theirs", "1", LONG);
  await expect(stage(ring[2].page)).toHaveAttribute("data-mine", "1");
  expect(ring.flatMap(({ noise }) => noise)).toEqual([]);
  for (const { context } of ring) await context.close();
});

test("com trinta clientes simulados, a roda tem dez, a conta diz quantos há nas outras, e quem abusa sai", async ({ browser }) => {
  test.setTimeout(90_000);
  const crowd = await Promise.all(Array.from({ length: 30 }, spark));
  const one = await device(browser);
  await one.page.goto(TOGETHER + PATH);
  await expect(stage(one.page)).toHaveAttribute("data-state", "in", LONG);
  await expect.poll(() => all(one.page)).toBe(31);
  expect(await here(one.page)).toBeLessThanOrEqual(10);
  await expect(one.page.getByText(/e mais \d+ em outras rodas|Só você nesta roda, e mais 30 em outras/)).toBeVisible();
  crowd.forEach(({ say }, at) => say({ do: "note", note: at % 10 }));
  await expect.poll(() => crowd.filter(({ heard }) => heard.some(({ done }) => done?.length)).length).toBe(30);
  // Um texto não cabe no que o serviço entende: quem tenta mandar sai.
  crowd[0].say({ do: "say", text: "oi" });
  for (let at = 0; at < 120; at++) crowd[1].say({ do: "glow" });
  await expect.poll(() => [crowd[0].line.readyState, crowd[1].line.readyState]).toEqual([WebSocket.CLOSED, WebSocket.CLOSED]);
  await expect.poll(() => all(one.page)).toBe(29);
  for (const { line } of crowd) line.close();
  await expect(one.page.getByText("Só você por aqui agora", { exact: true })).toBeVisible();
  expect(one.noise).toEqual([]);
  await one.context.close();
});
