import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { device, onPath, pairUp, press, TOGETHER, type Device } from "./pair";

// Dois lagos ao mesmo tempo, sem placa de vídeo.
test.describe.configure({ mode: "default", timeout: process.env.CI ? 180_000 : 60_000 });
const LAKE = "/lab/duas-janelas";

const count = (page: Page) =>
  page.locator(".lab-stage").evaluate(({ dataset }) => {
    const [here, passing, there] = [dataset.here, dataset.passing, dataset.there].map(Number);
    return { here, passing, there };
  });
/** Em cada aparelho, a conta fecha em treze a qualquer momento. */
const whole = async (pages: Page[]) => {
  for (const { here, passing, there } of await Promise.all(pages.map(count))) expect(here + passing + there).toBe(13);
};
/** Quando ninguém está no meio do caminho, os dois lagos juntos têm treze. */
const settled = (one: Page, two: Page) =>
  expect
    .poll(async () => {
      const [a, b] = await Promise.all([count(one), count(two)]);
      return a.passing + b.passing ? "a caminho" : a.here + b.here;
    }, { timeout: 20_000 })
    .toBe(13);
const quiet = (...devices: Device[]) => devices.forEach(({ noise }) => expect(noise).toEqual([]));

test("os peixes atravessam pela conexão direta, e o dedo diz o lado", async ({ browser }) => {
  const [one, two] = [await device(browser), await device(browser, { viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true })];
  await pairUp(one.page, two.page, LAKE);
  await onPath(one.page, "direct");
  await onPath(two.page, "direct");
  await expect.poll(async () => (await count(two.page)).here, { timeout: process.env.CI ? 90_000 : 30_000 }).toBeGreaterThan(0);
  await whole([one.page, two.page]);
  await one.page.getByRole("button", { name: "Em cima" }).click();
  await expect(one.page.locator(".lab-stage")).toHaveAttribute("data-seam", "top");
  await expect(two.page.locator(".lab-stage")).toHaveAttribute("data-seam", "bottom");
  // O dedo sai pela direita do celular.
  await two.page.evaluate(() => {
    const stage = document.querySelector(".lab-stage")!;
    const send = (type: string, x: number) => stage.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: "touch", clientX: x, clientY: 300 }));
    stage.setPointerCapture = () => {};
    send("pointerdown", 120);
    for (let x = 140; x <= 380; x += 20) send("pointermove", x);
    send("pointerup", 386);
  });
  await expect(two.page.locator(".lab-stage")).toHaveAttribute("data-seam", "right");
  await expect(one.page.locator(".lab-stage")).toHaveAttribute("data-seam", "left");
  await settled(one.page, two.page);
  // Quem sai devolve os peixes.
  await one.page.getByRole("button", { name: "Desligar", exact: true }).click();
  await expect(two.page.getByText("O outro aparelho saiu.")).toBeVisible();
  await expect.poll(async () => (await count(two.page)).here).toBe(13);
  quiet(one, two);
});

test("o caminho troca no meio da passagem de um peixe, com rede ruim, e nenhum se perde", async ({ browser }) => {
  const [one, two] = [await device(browser), await device(browser)];
  await pairUp(one.page, two.page, LAKE);
  const both = (name: string) => Promise.all([one, two].map(({ page }) => press(page, name)));
  await both("Ruim");
  for (const path of ["relay", "direct", "relay"] as const) {
    await expect.poll(async () => (await count(one.page)).passing + (await count(two.page)).passing, { timeout: 30_000, intervals: [30] }).toBeGreaterThan(0);
    await press(one.page, path === "relay" ? "VPS" : "Direto");
    await onPath(one.page, path);
    await onPath(two.page, path);
    await whole([one.page, two.page]);
  }
  await both("Boa");
  await settled(one.page, two.page);
  quiet(one, two);
});

test("sem WebRTC, o lago segue pelo serviço, e uma queda não muda a conta", async ({ browser }) => {
  const [one, two] = [await device(browser, {}, { direct: false }), await device(browser)];
  await pairUp(one.page, two.page, LAKE);
  await onPath(one.page, "relay");
  await expect.poll(async () => (await count(two.page)).here, { timeout: process.env.CI ? 90_000 : 30_000 }).toBeGreaterThan(0);
  await two.page.evaluate(() => window.__cut(4000));
  await expect(two.page.getByText("A conexão caiu. Voltando.")).toBeVisible({ timeout: 15_000 });
  await whole([one.page, two.page]);
  await expect(two.page.getByText("Dois aparelhos ligados")).toBeVisible({ timeout: 20_000 });
  await settled(one.page, two.page);
  quiet(one, two);
});

test("código errado explica, e o convite pelo link pede um clique antes de conectar", async ({ browser }) => {
  const [one, two] = [await device(browser), await device(browser)];
  await two.page.goto(`${TOGETHER}${LAKE}`);
  await two.page.getByRole("button", { name: "Usar outro aparelho" }).click();
  await two.page.getByRole("button", { name: "Tenho um código" }).click();
  await two.page.getByLabel("Código do outro aparelho").fill("abc");
  await two.page.getByRole("button", { name: "Entrar" }).click();
  await expect(two.page.getByText("São 6 letras, sem vogais.")).toBeVisible();
  await two.page.getByLabel("Código do outro aparelho").fill("bbbbbb");
  await two.page.getByRole("button", { name: "Entrar" }).click();
  await expect(two.page.getByText("O convite venceu ou não existe mais.")).toBeVisible();

  await one.page.goto(`${TOGETHER}${LAKE}`);
  await one.page.getByRole("button", { name: "Usar outro aparelho" }).click();
  await one.page.getByRole("button", { name: "Criar convite" }).click();
  await one.context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await one.page.getByRole("button", { name: "Copiar o link" }).click();
  await expect(one.page.getByText("Link copiado")).toBeVisible();
  const link = await one.page.evaluate(() => navigator.clipboard.readText());
  // A sala vai depois do #: o servidor do site nunca a vê.
  expect(new URL(link).hash).toMatch(/^#sala=[\w-]{22}$/);
  await two.page.goto("about:blank");
  await two.page.goto(link);
  await expect(two.page.getByText("Você foi convidado")).toBeVisible();
  await expect(one.page.getByRole("button", { name: "Desligar", exact: true })).toHaveCount(0);
  await two.page.getByRole("button", { name: "Entrar" }).click();
  await expect(one.page.getByRole("button", { name: "Desligar", exact: true })).toBeVisible();
  quiet(one, two);
});
