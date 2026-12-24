import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

type Stage = HTMLCanvasElement & { engine: { bearing(): { yaw: number; pitch: number } } };

test.use({ locale: "pt-BR", launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

/** Leva o cursor até o alvo, sem o cursor preso: a mira segue a posição dele na sala. */
async function shootTarget(page: Page) {
  const point = await page.locator("canvas").evaluate((canvas) => {
    const { yaw, pitch } = (canvas as Stage).engine.bearing();
    const box = canvas.getBoundingClientRect();
    return { x: box.left + ((1 - yaw / 0.62) / 2) * box.width, y: box.top + ((1 - pitch / 0.32) / 2) * box.height };
  });
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.up();
}

test("uma rodada inteira libera as skins certas e guarda", async ({ page }) => {
  // Sem placa de vídeo, o 3D roda no processador e disputa com os outros testes.
  test.slow();
  // Sem cursor preso o teste mira por posição, o mesmo caminho de quando o navegador nega.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error("negado"));
  });
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();

  const canvas = (await page.locator("canvas").boundingBox())!;
  await page.mouse.move(canvas.x + 40, canvas.y + 40);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByText("0 de 20, 1 erro")).toBeVisible();

  for (let hit = 0; hit < 20; hit++) await shootTarget(page);
  const verdict = page.getByRole("heading", { level: 2, name: /Você liberou/ });
  await expect(verdict).toBeFocused();
  await expect(verdict).toContainText("Azul elétrico");
  await expect(page.getByText("95%")).toBeVisible();
  await expect(page.getByText("Liberada, chega em breve")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Precisão/ })).toHaveAttribute("aria-disabled", "true");

  await page.getByRole("button", { name: "Azul elétrico" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Azul elétrico" })).toHaveAttribute("aria-pressed", "true");
});

test("Esc pausa, o console também, e a última cena fica no cartão da home", async ({ page }) => {
  test.slow();
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20")).toBeVisible();
  // Com o mouse preso, o Esc é do navegador e só solta o mouse. Um sinal só: o segundo fecharia a tela.
  const locked = await page.evaluate(() => {
    const held = document.pointerLockElement !== null;
    document.exitPointerLock();
    return held;
  });
  if (!locked) await page.keyboard.press("Escape");
  const resume = page.getByRole("button", { name: "Continuar" });
  await expect(resume).toBeFocused();
  await resume.click();
  await expect(resume).toBeHidden();
  await page.keyboard.press("Control+k");
  await expect(page.getByLabel("Comando")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(resume).toBeVisible();
  await page.getByRole("link", { name: "Fechar e voltar para o início" }).click();
  await expect(page.locator("[data-morph=aim] img")).toHaveAttribute("src", /^data:image\/jpeg/);
});

test("sem WebGL, a página explica", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/mira");
  await expect(page.getByText("Este navegador não conseguiu abrir o 3D.")).toBeVisible();
});

test("o Three.js só é baixado na página do jogo", async ({ page }) => {
  const heavy: string[] = [];
  page.on("response", async (response) => {
    if (response.url().endsWith(".js") && (await response.body().catch(() => Buffer.alloc(0))).includes("WebGLRenderer")) heavy.push(response.url());
  });
  await page.goto("/", { waitUntil: "networkidle" });
  expect(heavy).toEqual([]);
});
