import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR", timezoneId: "America/Sao_Paulo" });

const island = (page: Page) => page.locator(".island");
const timeline = (page: Page) => page.getByRole("slider", { name: "Dia do ano" });
const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(`2026-12-30T${time}:00-03:00`));

test("o cartão do GitHub abre a ilha, e o ano nasce do mar", async ({ page }) => {
  test.slow();
  await page.goto("/");
  await page.getByRole("link", { name: /contribuições no GitHub$/ }).click();
  await expect(page).toHaveURL("/github");
  await expect(page.getByRole("heading", { level: 1, name: "Meu ano no GitHub virou uma ilha" })).toBeVisible();
  // No teste não há placa de vídeo: a ilha abre pronta, e o filme começa no botão.
  await page.getByRole("button", { name: "Ver de novo" }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: "Pausar" }).click();
  const day = Number(await timeline(page).inputValue());
  expect(day).toBeLessThan(Number(await timeline(page).getAttribute("max")));
  await page.waitForTimeout(500);
  expect(Number(await timeline(page).inputValue())).toBe(day);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect.poll(async () => Number(await timeline(page).inputValue())).toBeGreaterThan(day);
});

test("sem WebGL, a página avisa e continua útil", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/github");
  await expect(island(page).getByRole("status")).toHaveText("O 3D não abriu neste aparelho. O mapa do ano continua na página inicial.");
  await expect(page.getByRole("link", { name: "Ver o perfil" })).toHaveAttribute("href", /github\.com/);
});

test.describe("com movimento reduzido", () => {
  // Aqui o 3D é desenhado pelo processador.
  test.slow();
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("a ilha já aparece pronta, e o céu segue o relógio de quem abriu", async ({ page }) => {
    await at(page, "22:10");
    await page.goto("/github");
    await expect(island(page)).toHaveAttribute("data-ink", "light");
    await expect(page.getByRole("button", { name: "Ver de novo" })).toBeEnabled({ timeout: 30_000 });
    expect(await timeline(page).inputValue()).toBe(await timeline(page).getAttribute("max"));

    const sky = page.getByRole("group", { name: "Hora do céu" });
    await expect(sky).toContainText("22:10");
    await sky.getByRole("button", { name: "Meio-dia" }).click();
    await expect(sky).toContainText("12:00");
    await expect(island(page)).toHaveAttribute("data-ink", "dark");
    await sky.getByRole("button", { name: "Agora" }).click();
    await expect(sky).toContainText("22:10");
  });

  test("o balão diz o que houve no dia que está debaixo do cursor", async ({ page }) => {
    await page.goto("/github");
    await expect(page.getByRole("button", { name: "Ver de novo" })).toBeEnabled({ timeout: 30_000 });
    const box = (await page.locator(".island canvas").boundingBox())!;
    const tip = page.locator(".island p + p").filter({ hasText: /^\d+ de \p{L}+ de 20\d\d$/u });
    await expect(async () => {
      await page.mouse.move(box.x + box.width / 2 - 8, box.y + box.height * 0.5);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.52);
      await expect(tip).toBeVisible({ timeout: 1500 });
    }).toPass();
    const balloon = (await tip.boundingBox())!;
    expect(Math.abs(balloon.x + balloon.width / 2 - (box.x + box.width / 2))).toBeLessThan(60);
  });

  test("as construções e o ano funcionam pelo teclado", async ({ page }) => {
    await page.goto("/github");
    const lighthouse = page.getByRole("group", { name: "Construções" }).getByRole("button").first();
    await expect(lighthouse).toBeEnabled({ timeout: 30_000 });
    await lighthouse.press("Enter");
    await expect(lighthouse).toHaveAttribute("aria-pressed", "true");
    await timeline(page).press("Home");
    await expect(timeline(page)).toHaveValue("0");
    await expect(timeline(page)).toHaveAttribute("aria-valuetext", /^\d+ de \S+: .*contribuiç/);
    await expect(lighthouse).toHaveAttribute("aria-pressed", "false");
    // Uma construção que ainda não existia neste dia traz o filme até ela.
    await lighthouse.press("Enter");
    await expect(timeline(page)).not.toHaveValue("0");
  });
});
