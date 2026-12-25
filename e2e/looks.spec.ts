import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR", colorScheme: "dark" });

/** Como se a pessoa já tivesse achado os segredos do treino de mira. */
const found = (page: Page, progress: object) => page.addInitScript((text) => localStorage.getItem("nsantos:mira") ?? localStorage.setItem("nsantos:mira", text), JSON.stringify(progress));

async function say(page: Page, ...commands: string[]) {
  const box = page.getByRole("dialog", { name: "Console" });
  await expect(async () => {
    if (!(await box.isVisible())) await page.keyboard.press("Control+k");
    await expect(box).toBeVisible({ timeout: 500 });
  }).toPass();
  for (const command of commands) {
    await box.getByLabel("Comando").fill(command);
    await box.getByLabel("Comando").press("Enter");
  }
  return box;
}

test("o tema escondido só abre com o segredo dele, fica na próxima visita e sai no botão", async ({ page }) => {
  await found(page, { open: ["diamante"] });
  await page.goto("/");
  const html = page.locator("html");
  const box = await say(page, "temas", "tema cs");
  await expect(box.getByText("liberado, digite tema blocos")).toBeVisible();
  await expect(box.getByText("Tema trancado: desarme a bomba da sala")).toBeVisible();
  await expect(html).not.toHaveAttribute("data-look");
  await say(page, "tema minecraft");
  // A troca espera o navegador desenhar, e uma máquina cheia demora.
  await expect(html).toHaveAttribute("data-look", "blocos", { timeout: 15_000 });
  // Vale desde o HTML, antes do React: sem piscar no tema comum.
  await page.goto("/", { waitUntil: "commit" });
  await expect(html).toHaveAttribute("data-look", "blocos");
  await page.getByRole("button", { name: "Usar tema claro" }).click();
  await expect(html).not.toHaveAttribute("data-look");
  await expect(html).not.toHaveClass(/dark/);
});

test.describe("sem movimento", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  for (const look of ["cs", "blocos", "neon", "mar"])
    test(`o tema ${look} é legível e cabe na tela, no computador e no celular`, async ({ page }) => {
      test.slow();
      await page.addInitScript((name) => {
        localStorage.setItem("nsantos:visual", name);
        localStorage.setItem("theme", "dark");
      }, look);
      for (const width of [1440, 360])
        for (const path of ["/", "/react-menu", "/experiencia", "/contato", "/recibo-livre"]) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(path);
          await expect(page.locator("html")).toHaveAttribute("data-look", look);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          const wide = await page.evaluate(() => {
            const body = document.querySelector("[data-panel] main") ?? document.querySelector("main")!;
            return Math.max(document.documentElement.scrollWidth - innerWidth, body.scrollWidth - body.clientWidth);
          });
          expect(wide, `${path} em ${width}`).toBeLessThanOrEqual(0);
          const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
          expect(violations.map(({ id, nodes }) => `${path} em ${width}, ${id}: ${nodes.map((node) => node.target).join(" | ")}`)).toEqual([]);
        }
    });

  test("quem pediu menos movimento não leva flashbang", async ({ page }) => {
    await page.goto("/");
    const box = await say(page, "flashbang");
    await expect(box.getByText("essa granada fica no bolso")).toBeVisible();
    await expect(page.locator("[data-flashbang]")).toHaveCount(0);
  });
});

test("trocar de tema sem parar chama uma flashbang, uma só, e o site volta", async ({ page }) => {
  await found(page, { sound: false });
  await page.goto("/");
  const button = page.getByRole("button", { name: /^Usar tema/ });
  for (let click = 0; click < 4; click++) await button.click();
  await page.waitForTimeout(300);
  await expect(page.locator("[data-flashbang]")).toHaveCount(0);
  await button.click();
  await expect(page.locator("[data-flashbang=branco]")).toHaveCount(1);
  // O clarão não prende ninguém: dá para clicar por baixo dele.
  await page.getByRole("link", { name: "Falar comigo" }).click();
  await expect(page).toHaveURL(/contato$/);
  await expect(page.locator("[data-flashbang]")).toHaveCount(0, { timeout: 8000 });
});

test("a sensibilidade do CS2 também entra pelo console", async ({ page }) => {
  await page.goto("/");
  const box = await say(page, "sensitivity 1.27", "sens");
  await expect(box.getByText("sensitivity = 1,27 (a do CS2)")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nsantos:mira")!).sensGame)).toBe("cs2");
});
