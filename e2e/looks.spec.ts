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

test("o tema escondido continua ao trocar de idioma", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("nsantos:visual", "neon");
    localStorage.setItem("theme", "dark");
  });
  await page.goto("/");
  const html = page.locator("html");
  for (const [link, lang] of [["English", "en"], ["Português", "pt-BR"]]) {
    await page.getByRole("link", { name: link }).first().click();
    await expect(html).toHaveAttribute("lang", lang);
    await expect(html).toHaveAttribute("data-look", "neon");
    await expect(html).toHaveClass(/dark/);
  }
});

test.describe("sem movimento", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  for (const look of ["cs", "blocos", "neon", "mar", "estacao"])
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

  test("quem pediu menos movimento não leva flash nem smoke", async ({ page }) => {
    await page.goto("/");
    const box = await say(page, "flashbang", "smoke");
    await expect(box.getByText("essa granada fica no bolso")).toHaveCount(2);
    await expect(page.locator("[data-grenade]")).toHaveCount(0);
  });
});

test("trocar de tema sem parar chama uma granada, uma só, e o site volta", async ({ page }) => {
  await found(page, { sound: false });
  // Como no WSL: o relógio do sistema é corrigido aos saltos, e isso não pode apagar a conta.
  await page.addInitScript(() => {
    const real = Date.now.bind(Date);
    const from = performance.now();
    Date.now = () => real() + Math.floor((performance.now() - from) / 250) * 3000;
  });
  await page.goto("/");
  const button = page.getByRole("button", { name: /^Usar tema/ });
  // Os cinco cliques têm de caber em quatro segundos: sem esperar a animação do tema entre um e outro.
  const press = () => button.evaluate((node: HTMLButtonElement) => node.click());
  for (let click = 0; click < 4; click++) await press();
  await page.waitForTimeout(300);
  await expect(page.locator("[data-grenade]")).toHaveCount(0);
  await press();
  // Flash ou smoke, no sorteio.
  await expect(page.locator("[data-grenade][data-burst]")).toHaveCount(1);
  // Ela não prende ninguém: dá para clicar por baixo.
  await page.getByRole("link", { name: "Falar comigo" }).click();
  await expect(page).toHaveURL(/contato$/);
  await expect(page.locator("[data-grenade]")).toHaveCount(0, { timeout: 15_000 });
});

test("a smoke escurece a tela, o clique abre um buraco e ela se desfaz", async ({ page }) => {
  await found(page, { sound: false });
  await page.goto("/");
  await say(page, "smoke");
  const smoke = page.locator("[data-grenade=smoke][data-burst] canvas");
  await expect(smoke).toBeVisible();
  /** Quanto a fumaça cobre num ponto da tela, de 0 a 1. */
  const cover = (x: number, y: number) =>
    smoke.evaluate((canvas: HTMLCanvasElement, [x, y]) => {
      // Lê numa cópia: ler várias vezes a tela que está sendo pintada faz o navegador reclamar.
      const pen = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d")!;
      pen.drawImage(canvas, 0, 0);
      return pen.getImageData((x / innerWidth) * canvas.width, (y / innerHeight) * canvas.height, 1, 1).data[3] / 255;
    }, [x, y] as const);
  await expect.poll(() => cover(120, 120)).toBeGreaterThan(0.9);
  await page.mouse.click(120, 120);
  await expect.poll(() => cover(120, 120), { intervals: [50] }).toBeLessThan(0.6);
  await expect(page.locator("[data-grenade]")).toHaveCount(0, { timeout: 15_000 });
});

test("a sensibilidade do CS2 também entra pelo console", async ({ page }) => {
  await page.goto("/");
  const box = await say(page, "sensitivity 1.27", "sens");
  await expect(box.getByText("sensitivity = 1,27 (a do CS2)")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nsantos:mira")!).sensGame)).toBe("cs2");
});
