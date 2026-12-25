import type { Page } from "@playwright/test";
import type { Making } from "../src/aim/making";
import { expect, test } from "./fixtures";

type Host = HTMLElement & { making: Making };
const state = (page: Page) => page.locator("[data-stage=ready]").evaluate((host) => (host as Host).making.state());
const chapter = (page: Page, id: string) => page.locator(`[data-chapter=${id}]`).evaluate((part) => part.scrollIntoView({ block: "center" }));
/** Quantos pontos da tela já têm tinta: o fundo começa preto. */
const ink = (page: Page) =>
  page.locator("[data-stage] ~ div canvas").nth(1).evaluate((canvas) => {
    // Lê numa cópia: ler várias vezes a tela que está sendo pintada faz o navegador reclamar.
    const copy = new OffscreenCanvas((canvas as HTMLCanvasElement).width, (canvas as HTMLCanvasElement).height);
    const pen = copy.getContext("2d")!;
    pen.drawImage(canvas as HTMLCanvasElement, 0, 0);
    const { data } = pen.getImageData(0, 0, copy.width, copy.height);
    return data.filter((value, at) => at % 4 === 0 && value > 90).length;
  });

test.use({ locale: "pt-BR" });
test.slow();

test("do jogo dá para ver como ele foi feito, e fechar volta para o cartão do jogo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Treino de mira" }).click();
  await page.getByRole("link", { name: "Como foi feito" }).click();
  await expect(page).toHaveURL("/mira/como-foi-feito");
  await expect(page.locator("[data-stage=ready]")).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/");
  await expect(page.locator("[data-panel]")).toHaveCount(0);
});

test("cada parte do texto mexe na arma", async ({ page }) => {
  await page.goto("/mira/como-foi-feito");
  await expect(page.locator("[data-stage=ready]")).toBeVisible({ timeout: 30_000 });
  expect(await state(page)).toMatchObject({ chapter: "inicio", skin: "dragao", split: 0 });

  await chapter(page, "pecas");
  await expect(page.getByText("Pistola: 59 peças")).toBeVisible();
  await expect.poll(async () => (await state(page)).split, { timeout: 30_000 }).toBeGreaterThan(0.9);

  await chapter(page, "camadas");
  await expect(page.getByRole("radio", { name: /^Forma/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /^Verniz/ })).toBeChecked({ timeout: 30_000 });
  await page.getByRole("radio", { name: /^Relevo/ }).check();
  expect(await state(page)).toMatchObject({ chapter: "camadas", layer: 2 });
  await expect(page.getByText("A folha do relevo")).toBeVisible();

  await chapter(page, "armas");
  await page.getByRole("button", { name: "Sniper" }).first().click();
  await expect(page.getByText(/pintou 2 skins/)).toBeVisible();
});

test("o filme da pintura para em qualquer ponto, e volta", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/mira/como-foi-feito");
  await expect(page.locator("[data-stage=ready]")).toBeVisible({ timeout: 30_000 });
  await chapter(page, "pincel");
  const film = page.getByRole("slider", { name: "Filme da pintura" });
  await expect(page.getByText("498 de 498 pinceladas")).toBeVisible();
  const whole = await ink(page);
  await film.fill("30");
  const part = await ink(page);
  expect(part).toBeLessThan(whole / 2);
  await film.fill("100");
  expect(await ink(page)).toBe(whole);
  await page.getByRole("button", { name: "Pintar de novo" }).click();
  await expect(page.getByRole("button", { name: "Parar" })).toBeVisible();
});

test("skin secreta só aparece para quem já achou", async ({ page }) => {
  await page.goto("/mira/como-foi-feito");
  await expect(page.locator("[data-stage=ready]")).toBeVisible({ timeout: 30_000 });
  const names = new Set<string>();
  for (let turn = 0; turn < 18; turn++) {
    await page.getByRole("button", { name: "Próxima skin" }).click();
    names.add((await state(page)).skin);
  }
  expect(names).toContain("grafite");
  for (const secret of ["ouro", "terminal", "desarme"]) expect(names).not.toContain(secret);
});

test.describe("no celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("todo controle na tela mexe no palco, mesmo com a próxima parte já aparecendo", async ({ page }) => {
    await page.goto("/mira/como-foi-feito");
    await expect(page.locator("[data-stage=ready]")).toBeVisible({ timeout: 30_000 });
    // As camadas já são a parte da vez, com a barra de abrir a arma ainda à vista.
    await page.locator("[data-chapter=camadas]").evaluate((part) => {
      const main = part.closest("main")!;
      main.scrollBy(0, part.getBoundingClientRect().top - main.getBoundingClientRect().top - main.clientHeight * 0.66);
    });
    await expect.poll(async () => (await state(page)).chapter).toBe("camadas");
    const open = page.getByRole("slider", { name: "Abrir a arma" });
    await expect(open).toBeInViewport();
    await open.fill("60");
    await expect.poll(async () => (await state(page)).split, { timeout: 30_000 }).toBeGreaterThan(0.55);
    expect(await state(page)).toMatchObject({ chapter: "pecas" });
    await expect(open).toHaveValue("60");
  });
});
