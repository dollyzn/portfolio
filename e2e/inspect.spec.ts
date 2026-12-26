import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR", colorScheme: "light" });

type Host = HTMLElement & { showcase?: { state(): { out: number; going: number; inspecting: boolean; yaw: number } } };
const look = (page: Page) => page.evaluate(() => document.querySelector<Host>("[aria-label^='A arma em 3D']")?.showcase?.state());

const save = (page: Page, progress: object) =>
  page.addInitScript((saved) => {
    if (localStorage.getItem("nsantos:mira") === null) localStorage.setItem("nsantos:mira", saved);
  }, JSON.stringify(progress));

async function open(page: Page) {
  await page.goto("/");
  const box = page.getByRole("dialog", { name: /./ });
  await expect(async () => {
    // Antes de a página acordar, o clique não faz nada; depois de aberta, a janela cobre o botão.
    if (!(await box.isVisible())) await page.getByRole("button", { name: "Inspecionar a arma" }).click({ timeout: 1000 });
    await expect(box).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect.poll(async () => (await look(page))?.out, { timeout: 30_000 }).toBe(1);
  return box;
}

test("a arma sai do cartão, gira, e o Esc devolve", async ({ page }) => {
  test.slow();
  await save(page, { gun: "rifle", guns: ["rifle"], skin: "mar", open: ["mar"], records: { rifle: 0.78 } });
  const box = await open(page);
  await expect(box.getByRole("heading", { name: "Maré" })).toBeVisible();
  await expect(box.getByText(/^Seu recorde: .+, 78%$/)).toBeVisible();
  await expect.poll(async () => (await look(page))?.inspecting).toBe(true);
  // Arrastar corta a animação e gira.
  const before = (await look(page))!.yaw;
  await page.mouse.move(500, 250);
  await page.mouse.down();
  await page.mouse.move(700, 260, { steps: 6 });
  const { inspecting, yaw } = (await look(page))!;
  await page.mouse.up();
  expect(inspecting).toBe(false);
  expect(yaw).not.toBe(before);
  await page.keyboard.press("f");
  await expect.poll(async () => (await look(page))?.inspecting).toBe(true);
  await page.keyboard.press("Escape");
  await expect(box).toBeHidden({ timeout: 20_000 });
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Inspecionar a arma" })).toBeFocused();
});

test("a trancada diz como liberar, e a liberada vai junto para o jogo", async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await save(page, { guns: ["smg"], open: ["eletrico"] });
  const box = await open(page);
  await expect(box.getByRole("heading", { name: "Grafite" })).toBeVisible();
  await box.getByRole("button", { name: "Rifle" }).click();
  await expect(box.getByText("Faça 45% com a submetralhadora")).toBeVisible();
  await expect(box.getByRole("link", { name: "Ir liberar" })).toBeVisible();
  await box.getByRole("button", { name: "Submetralhadora" }).click();
  await box.getByRole("button", { name: "Próxima skin" }).click();
  await expect(box.getByRole("heading", { name: "Azul elétrico" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include("dialog[open]").analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`)).toEqual([]);
  await box.getByRole("link", { name: "Jogar com esta" }).click();
  await expect(page).toHaveURL("/mira");
  await expect(box).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage["nsantos:mira"]))).toMatchObject({ gun: "smg", outfit: { smg: "eletrico" } });
});

test("a home não baixa o 3D antes de alguém chegar perto do botão", async ({ page }) => {
  const bodies: Promise<string>[] = [];
  page.on("response", (response) => {
    if (response.url().endsWith(".js")) bodies.push(response.text().catch(() => ""));
  });
  await page.goto("/", { waitUntil: "networkidle" });
  const heavy = async () => (await Promise.all(bodies)).some((body) => body.includes("WebGLRenderer"));
  expect(await heavy()).toBe(false);
  await page.getByRole("button", { name: "Inspecionar a arma" }).hover();
  await expect.poll(heavy, { timeout: 15_000 }).toBe(true);
});
